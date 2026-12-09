import crypto from "crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  coupons,
  courierShipments,
  customers,
  inventoryLevels,
  orderItems,
  orders,
  products,
  productVariants,
  returnRequests,
  shippingZones,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { normalizePhone } from "@/lib/phone";
import { invalidateCache } from "@/lib/ttl-cache";
import { toNumericString } from "@/lib/utils";
import {
  calculateShippingFee,
  listActiveShippingZonesWithRates,
} from "@/modules/checkout/shipping.service";
import { getStoreSettings } from "@/modules/cms/cms.service";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";
import {
  getOrCreateWalletByPhone,
  mutateWalletInTx,
} from "@/modules/wallet/wallet.service";
import {
  mapOrderToReceiptData,
  type EnrichedOrderForReceipt,
  type OrderStatusReceiptData,
  type ReceiptMode,
} from "./receipt-mapper";

function invalidateOrderCaches() {
  invalidateCache("analytics:");
  invalidateCache("command-center:");
  invalidateCache("admin:sidebar-counts");
}

export async function listAdminOrders(statusFilter?: string) {
  const allOrders = await db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt))
    .limit(200);

  const filtered = statusFilter
    ? allOrders.filter((o) => o.orderStatus === statusFilter)
    : allOrders;

  if (filtered.length === 0) return [];

  const orderIds = filtered.map((o) => o.id);
  const [items, shipments] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
    db
      .select()
      .from(courierShipments)
      .where(inArray(courierShipments.orderId, orderIds)),
  ]);

  const phoneStats = new Map<string, { total: number; rto: number }>();
  for (const o of allOrders) {
    if (o.orderStatus === "cancelled") continue;
    const prev = phoneStats.get(o.customerPhone) ?? { total: 0, rto: 0 };
    prev.total += 1;
    if (
      o.orderStatus === "returned" ||
      o.orderStatus === "pending_restock_inspection"
    ) {
      prev.rto += 1;
    }
    phoneStats.set(o.customerPhone, prev);
  }

  return filtered.map((o) => {
    const stats = phoneStats.get(o.customerPhone) ?? { total: 1, rto: 0 };
    return {
      ...o,
      customerOrderCount: stats.total,
      customerRtoCount: stats.rto,
      items: items.filter((i) => i.orderId === o.id),
      shipments: shipments.filter((s) => s.orderId === o.id),
    };
  });
}

async function enrichOrderForReceipt(
  order: typeof orders.$inferSelect
): Promise<EnrichedOrderForReceipt> {
  const [items, shipments, returns, zoneRow, customerRow, childOrderRow] =
    await Promise.all([
      db
        .select({
          item: orderItems,
          variantImage: productVariants.imageUrl,
          productImage: products.ogImageUrl,
        })
        .from(orderItems)
        .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .leftJoin(products, eq(productVariants.productId, products.id))
        .where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(courierShipments)
        .where(eq(courierShipments.orderId, order.id))
        .orderBy(desc(courierShipments.bookedAt)),
      db
        .select()
        .from(returnRequests)
        .where(eq(returnRequests.orderId, order.id))
        .orderBy(desc(returnRequests.createdAt)),
      order.shippingZoneId
        ? db
            .select({ name: shippingZones.name })
            .from(shippingZones)
            .where(eq(shippingZones.id, order.shippingZoneId))
            .limit(1)
        : Promise.resolve([]),
      order.customerId
        ? db
            .select({ email: customers.email })
            .from(customers)
            .where(eq(customers.id, order.customerId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({ orderNumber: orders.orderNumber })
        .from(orders)
        .where(eq(orders.parentOrderId, order.id))
        .limit(1),
    ]);

  return {
    ...order,
    shippingZoneName: zoneRow[0]?.name ?? null,
    customerEmail: customerRow[0]?.email ?? null,
    linkedExchangeOrderNumber: childOrderRow[0]?.orderNumber ?? null,
    items: items.map((row) => ({
      ...row.item,
      imageUrl: row.variantImage ?? row.productImage ?? null,
    })),
    shipments,
    returns,
  };
}

export async function getOrderDetailById(orderId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

  return enrichOrderForReceipt(order);
}

export async function getOrderReceiptById(
  orderId: string,
  mode: ReceiptMode
): Promise<OrderStatusReceiptData> {
  const [enriched, settings] = await Promise.all([
    getOrderDetailById(orderId),
    getStoreSettings(),
  ]);
  return mapOrderToReceiptData(enriched, settings, mode);
}

/**
 * Customer / Guest order status lookup by order number + normalized phone.
 * Strictly returns `mode="customer"` payload (no COGS or internal staff data).
 */
export async function getCustomerOrderReceipt(
  orderNumber: string,
  rawPhone: string
): Promise<OrderStatusReceiptData> {
  const phone = normalizePhone(rawPhone);
  const [order] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.orderNumber, orderNumber.trim().toUpperCase()),
        eq(orders.customerPhone, phone)
      )
    )
    .limit(1);

  if (!order) {
    throw new AppError(
      "Order not found for the given order number and phone",
      404,
      "ORDER_NOT_FOUND"
    );
  }

  const [enriched, settings] = await Promise.all([
    enrichOrderForReceipt(order),
    getStoreSettings(),
  ]);
  return mapOrderToReceiptData(enriched, settings, "customer");
}

export async function updateAdminOrder(
  orderId: string,
  input: {
    orderStatus?:
      | "pending_delivery_fee"
      | "pending"
      | "confirmed"
      | "packed"
      | "shipped"
      | "delivered"
      | "pending_restock_inspection"
      | "returned"
      | "exchanged"
      | "cancelled";
    paymentStatus?:
      | "unpaid"
      | "pending_delivery_fee"
      | "paid"
      | "partially_refunded"
      | "refunded";
    actualDeliveryCost?: string;
  },
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const updated = await withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!before) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    const deliveredAt =
      input.orderStatus === "delivered" && !before.deliveredAt
        ? new Date()
        : before.deliveredAt;

    const [after] = await tx
      .update(orders)
      .set({
        ...(input.orderStatus ? { orderStatus: input.orderStatus } : {}),
        ...(input.paymentStatus ? { paymentStatus: input.paymentStatus } : {}),
        ...(input.actualDeliveryCost !== undefined
          ? { actualDeliveryCost: input.actualDeliveryCost }
          : {}),
        deliveredAt,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "ORDER_STATUS_UPDATED",
      entityType: "order",
      entityId: orderId,
      beforeJson: {
        orderStatus: before.orderStatus,
        paymentStatus: before.paymentStatus,
        actualDeliveryCost: before.actualDeliveryCost,
      },
      afterJson: {
        orderStatus: after!.orderStatus,
        paymentStatus: after!.paymentStatus,
        actualDeliveryCost: after!.actualDeliveryCost,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return after!;
  });
  invalidateOrderCaches();
  return updated;
}

/**
 * Explicit staff confirmation for Return-to-Origin (RTO) restock inspection.
 * Only restores `available_qty` for inspected items approved by staff.
 */
export async function confirmRtoRestockInspection(
  orderId: string,
  input: {
    items: Array<{ orderItemId: string; restockQty: number }>;
    note?: string;
  },
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const result = await withTransaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    if (order.orderStatus !== "pending_restock_inspection") {
      throw new AppError(
        "Order is not awaiting RTO restock inspection",
        400,
        "INVALID_ORDER_STATE"
      );
    }

    const defaultWh = await getDefaultWarehouse(tx);
    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    const itemMap = new Map(items.map((i) => [i.id, i]));

    const restockedSummary: Array<{ sku: string; restockQty: number }> = [];

    for (const entry of input.items) {
      const oi = itemMap.get(entry.orderItemId);
      if (!oi) continue;
      const qty = Math.min(Math.max(0, Math.trunc(entry.restockQty)), oi.quantity);
      if (qty <= 0) continue;

      await ensureInventoryLevel(tx, defaultWh.id, oi.variantId, 0);
      const locked = await tx.execute(
        sql`SELECT id, available_qty FROM inventory_levels
            WHERE warehouse_id = ${defaultWh.id} AND variant_id = ${oi.variantId}
            FOR UPDATE`
      );
      const row = locked.rows[0] as
        | { id: string; available_qty: number }
        | undefined;
      if (row) {
        await tx
          .update(inventoryLevels)
          .set({
            availableQty: Number(row.available_qty) + qty,
            updatedAt: new Date(),
          })
          .where(eq(inventoryLevels.id, row.id));
      }

      restockedSummary.push({ sku: oi.skuSnapshot, restockQty: qty });
    }

    const [updatedOrder] = await tx
      .update(orders)
      .set({ orderStatus: "returned", updatedAt: new Date() })
      .where(eq(orders.id, orderId))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "RTO_RESTOCK_CONFIRMED",
      entityType: "order",
      entityId: orderId,
      beforeJson: { orderStatus: order.orderStatus },
      afterJson: {
        orderStatus: "returned",
        restockedItems: restockedSummary,
        note: input.note ?? null,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return { order: updatedOrder!, restockedSummary };
  });
  invalidateOrderCaches();
  return result;
}

export const adminCreateOrderSchema = z.object({
  customerName: z.string().min(1, "Customer name is required").max(150),
  customerPhone: z
    .string()
    .trim()
    .min(11, "Phone number must be exactly 11 digits")
    .max(32)
    .refine(
      (val) => val.replace(/\D/g, "").length === 11,
      "Phone number must be exactly 11 digits"
    ),
  shippingAddressLine: z.string().min(3, "Shipping address is required").max(500),
  city: z.string().max(100).optional(),
  area: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
  shippingZoneId: z.string().uuid().optional().nullable(),
  shippingFeeOverride: z.number().min(0).optional().nullable(),
  discountAmount: z.number().min(0).default(0),
  couponCode: z.string().max(60).optional().nullable(),
  internalNotes: z.string().max(1000).optional().nullable(),
  walletCreditToUse: z.number().min(0).default(0),
  coinsToRedeem: z.number().int().min(0).default(0),
  paymentMethod: z.enum(["cod", "online", "hybrid"]).default("cod"),
  paymentStatus: z
    .enum(["unpaid", "paid", "pending_delivery_fee"])
    .default("unpaid"),
  orderStatus: z
    .enum(["confirmed", "pending", "packed", "delivered"])
    .default("confirmed"),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1),
      })
    )
    .min(1, "Add at least one item"),
});

export async function getAdminOrderFormOptions() {
  const [defaultWh, settings, zones] = await Promise.all([
    getDefaultWarehouse(db),
    getStoreSettings(),
    listActiveShippingZonesWithRates(),
  ]);

  const rows = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      productTitle: products.title,
      sku: productVariants.sku,
      optionValuesJson: productVariants.optionValuesJson,
      price: productVariants.price,
      weightGrams: productVariants.weightGrams,
      variantPreorder: productVariants.isPreorder,
      productPreorder: products.isPreorder,
      availableQty: inventoryLevels.availableQty,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .leftJoin(
      inventoryLevels,
      and(
        eq(inventoryLevels.variantId, productVariants.id),
        eq(inventoryLevels.warehouseId, defaultWh.id)
      )
    )
    .where(and(eq(productVariants.isActive, true), eq(products.isActive, true)))
    .orderBy(asc(products.title), asc(productVariants.sku));

  const variants = rows.map((r) => {
    const opts = Object.values(r.optionValuesJson ?? {});
    const variantLabel = opts.length > 0 ? opts.join(" / ") : "Standard";
    const effectivePrice = Number.parseFloat(r.price);
    return {
      variantId: r.variantId,
      productId: r.productId,
      productTitle: r.productTitle,
      variantLabel,
      sku: r.sku,
      unitPrice: Number.isFinite(effectivePrice) ? effectivePrice : 0,
      weightGrams: r.weightGrams ?? 0,
      availableQty: r.availableQty ?? 0,
      isPreorder: Boolean(r.variantPreorder || r.productPreorder),
    };
  });

  return {
    currencySymbol: settings.currencySymbol,
    coinRedemptionValue: Number.parseFloat(settings.coinRedemptionValue),
    variants,
    shippingZones: zones.map((z) => ({
      id: z.id,
      name: z.name,
      baseFee: z.rates[0] ? Number.parseFloat(z.rates[0].baseFee) : 0,
      freeAboveAmount: z.rates[0]?.freeAboveAmount
        ? Number.parseFloat(z.rates[0].freeAboveAmount)
        : null,
    })),
  };
}

export async function createAdminManualOrder(
  input: z.infer<typeof adminCreateOrderSchema>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const normalizedPhone = normalizePhone(input.customerPhone);
  const settings = await getStoreSettings();

  // Combine duplicate variantIds if submitted twice
  const mergedMap = new Map<string, number>();
  for (const item of input.items) {
    mergedMap.set(
      item.variantId,
      (mergedMap.get(item.variantId) ?? 0) + item.quantity
    );
  }
  const mergedItems = Array.from(mergedMap.entries())
    .map(([variantId, quantity]) => ({ variantId, quantity }))
    .sort((a, b) => a.variantId.localeCompare(b.variantId));

  const created = await withTransaction(async (tx) => {
    const defaultWh = await getDefaultWarehouse(tx);

    // Link existing customer or register a customer profile for this phone
    let [existingCustomer] = await tx
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, normalizedPhone))
      .limit(1);

    if (!existingCustomer) {
      const [createdCustomer] = await tx
        .insert(customers)
        .values({
          name: input.customerName.trim(),
          phone: normalizedPhone,
          isVerified: false,
        })
        .returning({ id: customers.id });
      existingCustomer = createdCustomer;
    }

    await getOrCreateWalletByPhone(tx, normalizedPhone, existingCustomer?.id ?? null);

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

    for (const item of mergedItems) {
      const [row] = await tx
        .select({
          variant: productVariants,
          product: products,
        })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(eq(productVariants.id, item.variantId))
        .limit(1);

      if (!row || !row.variant.isActive || !row.product.isActive) {
        throw new AppError(
          `Selected product variant is unavailable`,
          400,
          "VARIANT_UNAVAILABLE"
        );
      }

      await ensureInventoryLevel(tx, defaultWh.id, item.variantId, 0);

      const locked = await tx.execute(
        sql`SELECT id, available_qty
            FROM inventory_levels
            WHERE warehouse_id = ${defaultWh.id} AND variant_id = ${item.variantId}
            FOR UPDATE`
      );
      const inv = locked.rows[0] as
        | { id: string; available_qty: number }
        | undefined;

      if (!inv) {
        throw new AppError("Inventory row missing", 500, "INVENTORY_MISSING");
      }

      const available = Number(inv.available_qty);
      const isPreorder = row.variant.isPreorder || row.product.isPreorder;
      if (!isPreorder && available < item.quantity) {
        throw new AppError(
          `Insufficient stock for ${row.variant.sku} (requested ${item.quantity}, available ${available})`,
          409,
          "INSUFFICIENT_STOCK"
        );
      }

      await tx
        .update(inventoryLevels)
        .set({
          availableQty: Math.max(0, available - item.quantity),
          updatedAt: new Date(),
        })
        .where(eq(inventoryLevels.id, inv.id));

      const unitPriceNum = Number.parseFloat(row.variant.price);
      const lineTotalNum = Math.round(unitPriceNum * item.quantity * 100) / 100;
      subtotal += lineTotalNum;
      totalWeightGrams += (row.variant.weightGrams ?? 0) * item.quantity;

      const optValues = Object.values(row.variant.optionValuesJson ?? {});
      preparedItems.push({
        variantId: item.variantId,
        productTitleSnapshot: row.product.title,
        variantLabelSnapshot:
          optValues.length > 0 ? optValues.join(" / ") : "Standard",
        skuSnapshot: row.variant.sku,
        quantity: item.quantity,
        unitPrice: toNumericString(unitPriceNum),
        costPriceSnapshot: row.variant.costPrice ?? "0.00",
        lineTotal: toNumericString(lineTotalNum),
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;

    let shippingFeeNum = 0;
    if (
      typeof input.shippingFeeOverride === "number" &&
      Number.isFinite(input.shippingFeeOverride)
    ) {
      shippingFeeNum = Math.round(input.shippingFeeOverride * 100) / 100;
    } else if (input.shippingZoneId) {
      const calc = await calculateShippingFee({
        zoneId: input.shippingZoneId,
        subtotalAmount: subtotal,
        totalWeightGrams,
      });
      shippingFeeNum = Number.parseFloat(calc.shippingFee);
    }

    const discountNum = Math.round(input.discountAmount * 100) / 100;
    const coinValue = Number.parseFloat(settings.coinRedemptionValue);
    const coinDiscountNum =
      Math.round(input.coinsToRedeem * coinValue * 100) / 100;
    const creditUsedNum = Math.round(input.walletCreditToUse * 100) / 100;

    const grossTotal = subtotal + shippingFeeNum;
    const totalDeductions = discountNum + coinDiscountNum + creditUsedNum;
    if (totalDeductions > grossTotal) {
      throw new AppError(
        "Discounts, store credit, and coins cannot exceed order total",
        400,
        "EXCESSIVE_DISCOUNT"
      );
    }

    const finalTotal = Math.max(
      0,
      Math.round((grossTotal - totalDeductions) * 100) / 100
    );

    const effectivePaymentStatus =
      finalTotal === 0 ? "paid" : input.paymentStatus;

    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    const orderNumber = `ORD-${datePart}-${rand}`;

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: existingCustomer?.id ?? null,
        customerPhone: normalizedPhone,
        customerName: input.customerName.trim(),
        shippingAddressJson: {
          recipientName: input.customerName.trim(),
          phone: normalizedPhone,
          addressLine: input.shippingAddressLine.trim(),
          city: input.city?.trim() || undefined,
          area: input.area?.trim() || undefined,
          notes: input.notes?.trim() || undefined,
        },
        shippingZoneId: input.shippingZoneId ?? null,
        subtotalAmount: toNumericString(subtotal),
        discountAmount: toNumericString(discountNum),
        shippingFee: toNumericString(shippingFeeNum),
        walletCreditUsed: toNumericString(creditUsedNum),
        coinsRedeemed: input.coinsToRedeem,
        coinDiscountAmount: toNumericString(coinDiscountNum),
        totalAmount: toNumericString(finalTotal),
        paymentMethod: input.paymentMethod,
        paymentStatus: effectivePaymentStatus,
        orderStatus: input.orderStatus,
        couponCode: input.couponCode?.trim().toUpperCase() || null,
        internalNotes: input.internalNotes?.trim() || null,
        deliveredAt: input.orderStatus === "delivered" ? new Date() : null,
      })
      .returning();

    if (input.couponCode?.trim()) {
      const normalizedCode = input.couponCode.trim().toUpperCase();
      await tx
        .update(coupons)
        .set({
          usedCount: sql`${coupons.usedCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(coupons.code, normalizedCode));
    }

    await tx.insert(orderItems).values(
      preparedItems.map((pi) => ({
        orderId: createdOrder!.id,
        ...pi,
      }))
    );

    if (creditUsedNum > 0) {
      await mutateWalletInTx(tx, {
        phone: normalizedPhone,
        customerId: existingCustomer?.id ?? null,
        currencyType: "credit",
        deltaAmount: -creditUsedNum,
        reasonType: "order_payment",
        referenceId: createdOrder!.id,
        note: `Manual order ${orderNumber} store credit applied by staff`,
        actorType: "staff",
        actorId: ctx.staffUserId,
        ipAddress: ctx.ipAddress,
      });
    }

    if (input.coinsToRedeem > 0) {
      await mutateWalletInTx(tx, {
        phone: normalizedPhone,
        customerId: existingCustomer?.id ?? null,
        currencyType: "coin",
        deltaAmount: -input.coinsToRedeem,
        reasonType: "coin_redemption",
        referenceId: createdOrder!.id,
        note: `Manual order ${orderNumber} coins redeemed by staff`,
        actorType: "staff",
        actorId: ctx.staffUserId,
        ipAddress: ctx.ipAddress,
      });
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "ADMIN_ORDER_CREATED",
      entityType: "order",
      entityId: createdOrder!.id,
      afterJson: {
        orderNumber,
        customerPhone: normalizedPhone,
        itemCount: preparedItems.length,
        totalAmount: toNumericString(finalTotal),
        paymentMethod: input.paymentMethod,
        paymentStatus: effectivePaymentStatus,
        orderStatus: input.orderStatus,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return createdOrder!;
  });
  invalidateOrderCaches();
  return created;
}
