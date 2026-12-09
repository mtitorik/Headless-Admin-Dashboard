import crypto from "crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { type DbTransaction, withTransaction } from "@/db";
import {
  inventoryLevels,
  orderItems,
  orders,
  products,
  productVariants,
  stockReservations,
  webhookEvents,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { normalizePhone } from "@/lib/phone";
import { toNumericString } from "@/lib/utils";
import { verifyOtpCodeOnly } from "@/modules/auth/customer-auth.service";
import { getStoreSettings } from "@/modules/cms/cms.service";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";
import { mutateWalletInTx } from "@/modules/wallet/wallet.service";
import { clearCart, type CartIdentity } from "./cart.service";
import { calculateShippingFee } from "./shipping.service";

export const reserveCheckoutSchema = z.object({
  checkoutSessionId: z.string().min(8).max(128),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
});

export const submitCheckoutSchema = z.object({
  checkoutSessionId: z.string().min(8).max(128).optional(),
  customerName: z.string().min(1).max(150),
  customerPhone: z.string().min(8).max(32),
  shippingZoneId: z.string().uuid(),
  shippingRateId: z.string().uuid().optional(),
  shippingAddress: z.object({
    recipientName: z.string().min(1).max(150),
    phone: z.string().min(8).max(32),
    addressLine: z.string().min(3).max(500),
    city: z.string().max(100).optional(),
    area: z.string().max(100).optional(),
    postalCode: z.string().max(32).optional(),
    notes: z.string().max(500).optional(),
  }),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  paymentMethod: z.enum(["cod", "online", "hybrid"]).default("cod"),
  walletCreditToUse: z.number().min(0).default(0),
  coinsToRedeem: z.number().int().min(0).default(0),
  walletOtpCode: z.string().optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(180).optional(),
});

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${rand}`;
}

async function reserveItemsInTx(
  tx: DbTransaction,
  params: {
    warehouseId: string;
    checkoutSessionId: string;
    orderId?: string | null;
    items: Array<{ variantId: string; quantity: number }>;
    expiresAt: Date;
  }
) {
  // Sort by variantId to avoid PostgreSQL lock ordering deadlocks
  const sorted = [...params.items].sort((a, b) =>
    a.variantId.localeCompare(b.variantId)
  );

  const createdReservations = [];

  for (const item of sorted) {
    const [variant] = await tx
      .select({
        variant: productVariants,
        product: products,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(eq(productVariants.id, item.variantId))
      .limit(1);

    if (!variant || !variant.variant.isActive || !variant.product.isActive) {
      throw new AppError(
        `Variant ${item.variantId} is unavailable`,
        400,
        "VARIANT_UNAVAILABLE"
      );
    }

    await ensureInventoryLevel(tx, params.warehouseId, item.variantId, 0);

    const locked = await tx.execute(
      sql`SELECT id, available_qty, reserved_qty
          FROM inventory_levels
          WHERE warehouse_id = ${params.warehouseId} AND variant_id = ${item.variantId}
          FOR UPDATE`
    );

    const row = locked.rows[0] as
      | { id: string; available_qty: number; reserved_qty: number }
      | undefined;

    if (!row) {
      throw new AppError("Inventory row missing", 500, "INVENTORY_MISSING");
    }

    const available = Number(row.available_qty);
    const reserved = Number(row.reserved_qty);
    const isPreorder = variant.variant.isPreorder || variant.product.isPreorder;

    if (!isPreorder && available < item.quantity) {
      throw new AppError(
        `Insufficient stock for SKU ${variant.variant.sku} (requested ${item.quantity}, available ${available})`,
        409,
        "INSUFFICIENT_STOCK"
      );
    }

    // For normal items decrement available_qty; for preorder clamp available_qty at 0
    const nextAvailable = Math.max(0, available - item.quantity);
    const nextReserved = reserved + item.quantity;

    await tx
      .update(inventoryLevels)
      .set({
        availableQty: nextAvailable,
        reservedQty: nextReserved,
        updatedAt: new Date(),
      })
      .where(eq(inventoryLevels.id, row.id));

    const [res] = await tx
      .insert(stockReservations)
      .values({
        variantId: item.variantId,
        warehouseId: params.warehouseId,
        checkoutSessionId: params.checkoutSessionId,
        orderId: params.orderId ?? null,
        quantity: item.quantity,
        expiresAt: params.expiresAt,
        status: "active",
      })
      .returning();

    createdReservations.push(res!);
  }

  return createdReservations;
}

/**
 * Step 1 of Checkout (Section 3.1): Locks inventory with `FOR UPDATE` and creates
 * X-minute `stock_reservations` when customer enters checkout.
 */
export async function reserveCheckoutStock(
  input: z.infer<typeof reserveCheckoutSchema>
) {
  const settings = await getStoreSettings();
  const expiresAt = new Date(
    Date.now() + settings.stockReservationMinutes * 60 * 1000
  );

  return withTransaction(async (tx) => {
    const defaultWh = await getDefaultWarehouse(tx);

    // Release any previous active reservations for this checkoutSessionId first
    const prevActive = await tx
      .select()
      .from(stockReservations)
      .where(
        and(
          eq(stockReservations.checkoutSessionId, input.checkoutSessionId),
          eq(stockReservations.status, "active")
        )
      );

    for (const prev of prevActive) {
      const locked = await tx.execute(
        sql`SELECT id, available_qty, reserved_qty
            FROM inventory_levels
            WHERE warehouse_id = ${prev.warehouseId} AND variant_id = ${prev.variantId}
            FOR UPDATE`
      );
      const row = locked.rows[0] as
        | { id: string; available_qty: number; reserved_qty: number }
        | undefined;
      if (row) {
        await tx
          .update(inventoryLevels)
          .set({
            availableQty: Number(row.available_qty) + prev.quantity,
            reservedQty: Math.max(0, Number(row.reserved_qty) - prev.quantity),
            updatedAt: new Date(),
          })
          .where(eq(inventoryLevels.id, row.id));
      }
      await tx
        .update(stockReservations)
        .set({ status: "released", updatedAt: new Date() })
        .where(eq(stockReservations.id, prev.id));
    }

    const reservations = await reserveItemsInTx(tx, {
      warehouseId: defaultWh.id,
      checkoutSessionId: input.checkoutSessionId,
      items: input.items,
      expiresAt,
    });

    return {
      checkoutSessionId: input.checkoutSessionId,
      expiresAt,
      reservationMinutes: settings.stockReservationMinutes,
      reservations,
    };
  });
}

/**
 * Step 2 of Checkout: Creates the order with COGS snapshots, optional wallet/coin
 * redemption, and transitions reservations according to `require_prepaid_delivery_fee`.
 */
export async function submitCheckoutOrder(
  input: z.infer<typeof submitCheckoutSchema>,
  identity: CartIdentity,
  ipAddress?: string
) {
  const normalizedPhone = normalizePhone(input.customerPhone);
  const settings = await getStoreSettings();

  // Only bypass OTP if the authenticated customer's phone matches the target wallet phone!
  const wantsWalletRedeem =
    input.walletCreditToUse > 0 || input.coinsToRedeem > 0;
  if (wantsWalletRedeem) {
    const isAuthenticatedOwner = Boolean(
      identity.customerId &&
        identity.customerPhone &&
        normalizePhone(identity.customerPhone) === normalizedPhone
    );
    if (!isAuthenticatedOwner) {
      if (!input.walletOtpCode) {
        throw new AppError(
          "Phone OTP verification (walletOtpCode) is required for wallet/coin redemption",
          401,
          "WALLET_OTP_REQUIRED"
        );
      }
      await verifyOtpCodeOnly(normalizedPhone, input.walletOtpCode, "wallet_redeem");
    }
  }

  const order = await withTransaction(async (tx) => {
    const defaultWh = await getDefaultWarehouse(tx);
    const variantIds = input.items.map((i) => i.variantId);

    const variantRows = await tx
      .select({
        variant: productVariants,
        product: products,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(inArray(productVariants.id, variantIds));

    const variantMap = new Map(variantRows.map((r) => [r.variant.id, r]));

    let subtotal = 0;
    let totalWeightGrams = 0;
    const preparedItems: Array<{
      variantId: string;
      productTitleSnapshot: string;
      variantLabelSnapshot: string;
      skuSnapshot: string;
      quantity: number;
      unitPrice: string;
      costPriceSnapshot: string;
      lineTotal: string;
    }> = [];

    for (const item of input.items) {
      const found = variantMap.get(item.variantId);
      if (!found || !found.variant.isActive || !found.product.isActive) {
        throw new AppError(
          `Variant ${item.variantId} is not available`,
          400,
          "VARIANT_UNAVAILABLE"
        );
      }
      const unitPriceNum = Number.parseFloat(found.variant.price);
      const lineTotalNum = unitPriceNum * item.quantity;
      subtotal += lineTotalNum;
      totalWeightGrams += found.variant.weightGrams * item.quantity;

      const labelParts = Object.entries(found.variant.optionValuesJson).map(
        ([k, v]) => `${k}: ${v}`
      );
      preparedItems.push({
        variantId: found.variant.id,
        productTitleSnapshot: found.product.title,
        variantLabelSnapshot: labelParts.join(" / ") || "Default",
        skuSnapshot: found.variant.sku,
        quantity: item.quantity,
        unitPrice: found.variant.price,
        costPriceSnapshot: found.variant.costPrice,
        lineTotal: toNumericString(lineTotalNum),
      });
    }

    const shipping = await calculateShippingFee({
      zoneId: input.shippingZoneId,
      subtotalAmount: subtotal,
      totalWeightGrams,
      rateId: input.shippingRateId,
    });

    const shippingFeeNum = Number.parseFloat(shipping.shippingFee);
    const coinValue = Number.parseFloat(settings.coinRedemptionValue);
    const coinDiscountNum =
      Math.round(input.coinsToRedeem * coinValue * 100) / 100;
    const creditUsedNum = Math.round(input.walletCreditToUse * 100) / 100;

    const grossTotal = subtotal + shippingFeeNum;
    const totalDeductions = coinDiscountNum + creditUsedNum;
    if (totalDeductions > grossTotal) {
      throw new AppError(
        "Wallet credit and coin redemption cannot exceed order total",
        400,
        "EXCESSIVE_WALLET_REDEMPTION"
      );
    }
    const finalTotal = Math.max(
      0,
      Math.round((grossTotal - totalDeductions) * 100) / 100
    );

    const requiresPrepaidDelivery =
      settings.requirePrepaidDeliveryFee &&
      shippingFeeNum > 0 &&
      input.paymentMethod !== "online";

    const holdsReservationForPayment =
      requiresPrepaidDelivery || input.paymentMethod === "online";

    const orderStatus = requiresPrepaidDelivery
      ? "pending_delivery_fee"
      : input.paymentMethod === "online"
        ? "pending"
        : "confirmed";

    const paymentStatus = requiresPrepaidDelivery
      ? "pending_delivery_fee"
      : finalTotal === 0
        ? "paid"
        : "unpaid";

    const reservationExpiresAt = holdsReservationForPayment
      ? new Date(Date.now() + settings.stockReservationMinutes * 60 * 1000)
      : null;

    const orderNumber = generateOrderNumber();

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: identity.customerId ?? null,
        customerPhone: normalizedPhone,
        customerName: input.customerName.trim(),
        shippingAddressJson: {
          ...input.shippingAddress,
          phone: normalizePhone(input.shippingAddress.phone),
        },
        shippingZoneId: input.shippingZoneId,
        subtotalAmount: toNumericString(subtotal),
        discountAmount: "0.00",
        shippingFee: shipping.shippingFee,
        walletCreditUsed: toNumericString(creditUsedNum),
        coinsRedeemed: input.coinsToRedeem,
        coinDiscountAmount: toNumericString(coinDiscountNum),
        totalAmount: toNumericString(finalTotal),
        paymentMethod: input.paymentMethod,
        paymentStatus,
        orderStatus,
        utmSource: input.utmSource ?? null,
        utmMedium: input.utmMedium ?? null,
        utmCampaign: input.utmCampaign ?? null,
        reservationExpiresAt,
      })
      .returning();

    await tx.insert(orderItems).values(
      preparedItems.map((pi) => ({
        orderId: createdOrder!.id,
        ...pi,
      }))
    );

    // Handle stock reservations: either attach existing active checkout reservations or reserve now
    const checkoutSessionId =
      input.checkoutSessionId ?? `order-${createdOrder!.id}`;

    let activeReservations = input.checkoutSessionId
      ? await tx
          .select()
          .from(stockReservations)
          .where(
            and(
              eq(stockReservations.checkoutSessionId, input.checkoutSessionId),
              eq(stockReservations.status, "active")
            )
          )
      : [];

    const reservationsMatchItems =
      activeReservations.length === input.items.length &&
      input.items.every((item) =>
        activeReservations.some(
          (r) => r.variantId === item.variantId && r.quantity === item.quantity
        )
      );

    if (activeReservations.length === 0 || !reservationsMatchItems) {
      if (activeReservations.length > 0 && !reservationsMatchItems) {
        throw new AppError(
          "Checkout reservation does not match submitted cart items",
          409,
          "RESERVATION_MISMATCH"
        );
      }
      activeReservations = await reserveItemsInTx(tx, {
        warehouseId: defaultWh.id,
        checkoutSessionId,
        orderId: createdOrder!.id,
        items: input.items,
        expiresAt:
          reservationExpiresAt ??
          new Date(Date.now() + settings.stockReservationMinutes * 60 * 1000),
      });
    } else {
      await tx
        .update(stockReservations)
        .set({
          orderId: createdOrder!.id,
          ...(reservationExpiresAt ? { expiresAt: reservationExpiresAt } : {}),
          updatedAt: new Date(),
        })
        .where(
          inArray(
            stockReservations.id,
            activeReservations.map((r) => r.id)
          )
        );
    }

    // If order is immediately confirmed (standard COD with prepaid delivery toggle OFF),
    // convert reservations immediately (decrement reserved_qty, mark 'converted').
    if (!holdsReservationForPayment) {
      for (const res of activeReservations) {
        const locked = await tx.execute(
          sql`SELECT id, reserved_qty FROM inventory_levels
              WHERE warehouse_id = ${res.warehouseId} AND variant_id = ${res.variantId}
              FOR UPDATE`
        );
        const row = locked.rows[0] as
          | { id: string; reserved_qty: number }
          | undefined;
        if (row) {
          await tx
            .update(inventoryLevels)
            .set({
              reservedQty: Math.max(0, Number(row.reserved_qty) - res.quantity),
              updatedAt: new Date(),
            })
            .where(eq(inventoryLevels.id, row.id));
        }
        await tx
          .update(stockReservations)
          .set({ status: "converted", updatedAt: new Date() })
          .where(eq(stockReservations.id, res.id));
      }
    }

    // Deduct Store Credit and/or Loyalty Coins atomically
    if (creditUsedNum > 0) {
      await mutateWalletInTx(tx, {
        phone: normalizedPhone,
        customerId: identity.customerId ?? null,
        currencyType: "credit",
        deltaAmount: -creditUsedNum,
        reasonType: "order_payment",
        referenceId: createdOrder!.id,
        note: `Store credit applied to ${orderNumber}`,
        actorType: "customer",
        actorId: identity.customerId ?? normalizedPhone,
        ipAddress: ipAddress ?? null,
      });
    }

    if (input.coinsToRedeem > 0) {
      await mutateWalletInTx(tx, {
        phone: normalizedPhone,
        customerId: identity.customerId ?? null,
        currencyType: "coin",
        deltaAmount: -input.coinsToRedeem,
        reasonType: "coin_redemption",
        referenceId: createdOrder!.id,
        note: `Loyalty coins redeemed on ${orderNumber}`,
        actorType: "customer",
        actorId: identity.customerId ?? normalizedPhone,
        ipAddress: ipAddress ?? null,
      });
    }

    await writeAuditLog(tx, {
      actorType: "customer",
      actorId: identity.customerId ?? normalizedPhone,
      action: "ORDER_CREATED",
      entityType: "order",
      entityId: createdOrder!.id,
      afterJson: {
        orderNumber,
        orderStatus,
        paymentStatus,
        totalAmount: createdOrder!.totalAmount,
        requiresPrepaidDelivery,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      order: createdOrder!,
      items: preparedItems,
      requiresPrepaidDelivery,
    };
  });

  // Clear cart after successful order commit
  if (identity.customerId || identity.sessionToken) {
    await clearCart(identity).catch(() => undefined);
  }

  return order;
}

/**
 * Idempotent payment / prepaid delivery fee webhook handler.
 * Moves pending_delivery_fee / pending order to confirmed and converts active reservations.
 */
export async function handlePaymentWebhook(input: {
  provider: string;
  eventId: string;
  eventType: "payment_succeeded" | "delivery_fee_paid";
  orderNumber: string;
  rawPayload: Record<string, unknown>;
  ipAddress?: string;
}) {
  return withTransaction(async (tx) => {
    const [existingEvent] = await tx
      .select()
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.provider, input.provider),
          eq(webhookEvents.eventId, input.eventId)
        )
      )
      .limit(1);

    if (existingEvent) {
      return { deduplicated: true, orderNumber: input.orderNumber };
    }

    await tx.insert(webhookEvents).values({
      provider: input.provider,
      eventId: input.eventId,
      eventType: input.eventType,
      payloadJson: input.rawPayload,
    });

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, input.orderNumber))
      .limit(1);

    if (!order) {
      throw new AppError("Order not found for payment webhook", 404, "ORDER_NOT_FOUND");
    }

    if (order.orderStatus === "cancelled") {
      throw new AppError(
        "Order was already cancelled (reservation expired)",
        409,
        "ORDER_ALREADY_CANCELLED"
      );
    }

    const nextPaymentStatus =
      input.eventType === "payment_succeeded" ? "paid" : "unpaid";

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        orderStatus: "confirmed",
        paymentStatus: nextPaymentStatus,
        reservationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    const activeRes = await tx
      .select()
      .from(stockReservations)
      .where(
        and(
          eq(stockReservations.orderId, order.id),
          eq(stockReservations.status, "active")
        )
      );

    for (const res of activeRes) {
      const locked = await tx.execute(
        sql`SELECT id, reserved_qty FROM inventory_levels
            WHERE warehouse_id = ${res.warehouseId} AND variant_id = ${res.variantId}
            FOR UPDATE`
      );
      const row = locked.rows[0] as
        | { id: string; reserved_qty: number }
        | undefined;
      if (row) {
        await tx
          .update(inventoryLevels)
          .set({
            reservedQty: Math.max(0, Number(row.reserved_qty) - res.quantity),
            updatedAt: new Date(),
          })
          .where(eq(inventoryLevels.id, row.id));
      }
      await tx
        .update(stockReservations)
        .set({ status: "converted", updatedAt: new Date() })
        .where(eq(stockReservations.id, res.id));
    }

    await writeAuditLog(tx, {
      actorType: "webhook",
      actorId: input.provider,
      action: "PAYMENT_WEBHOOK_CONFIRMED",
      entityType: "order",
      entityId: order.id,
      beforeJson: {
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
      },
      afterJson: {
        orderStatus: updatedOrder!.orderStatus,
        paymentStatus: updatedOrder!.paymentStatus,
        eventId: input.eventId,
        eventType: input.eventType,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return { deduplicated: false, order: updatedOrder! };
  });
}
