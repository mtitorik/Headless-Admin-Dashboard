import crypto from "crypto";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  inventoryLevels,
  orderItems,
  orders,
  products,
  productVariants,
  returnItems,
  returnProofs,
  returnRequests,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { toNumericString } from "@/lib/utils";
import { getStoreSettings } from "@/modules/cms/cms.service";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";
import { mutateWalletInTx } from "@/modules/wallet/wallet.service";

export const createReturnRequestSchema = z.object({
  orderId: z.string().uuid(),
  requestType: z.enum(["return", "exchange"]),
  reason: z.string().min(3).max(2000),
  items: z
    .array(
      z.object({
        orderItemId: z.string().uuid(),
        quantity: z.number().int().min(1),
        restockItem: z.boolean().default(false),
        exchangeVariantId: z.string().uuid().nullable().optional(),
      })
    )
    .min(1),
  proofs: z
    .array(
      z.object({
        mediaType: z.enum(["image", "video"]),
        mediaUrl: z.string().min(1),
        fileSizeBytes: z.number().int().min(1),
      })
    )
    .default([]),
});

export const resolveReturnRequestSchema = z.object({
  decision: z.enum(["approved", "rejected", "completed"]),
  restockOverrides: z
    .array(
      z.object({
        returnItemId: z.string().uuid(),
        restockItem: z.boolean(),
      })
    )
    .optional(),
  refundMethod: z.enum(["store_credit", "manual_payout"]).nullable().optional(),
  refundAmount: z.number().min(0).optional(),
  payoutReference: z.string().max(160).nullable().optional(),
});

export async function listAdminReturnRequests() {
  const requests = await db
    .select({
      request: returnRequests,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerPhone: orders.customerPhone,
    })
    .from(returnRequests)
    .innerJoin(orders, eq(returnRequests.orderId, orders.id))
    .orderBy(desc(returnRequests.createdAt))
    .limit(200);

  if (requests.length === 0) return [];
  const ids = requests.map((r) => r.request.id);

  const [itemRows, proofs] = await Promise.all([
    db
      .select({
        item: returnItems,
        productTitle: orderItems.productTitleSnapshot,
        variantLabel: orderItems.variantLabelSnapshot,
        sku: orderItems.skuSnapshot,
      })
      .from(returnItems)
      .leftJoin(orderItems, eq(returnItems.orderItemId, orderItems.id))
      .where(inArray(returnItems.returnRequestId, ids)),
    db
      .select()
      .from(returnProofs)
      .where(inArray(returnProofs.returnRequestId, ids)),
  ]);

  const items = itemRows.map((row) => ({
    ...row.item,
    productTitle: row.productTitle ?? "Order Item",
    variantLabel: row.variantLabel ?? null,
    sku: row.sku ?? null,
  }));

  return requests.map((r) => ({
    ...r.request,
    orderNumber: r.orderNumber,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    items: items.filter((i) => i.returnRequestId === r.request.id),
    proofs: proofs.filter((p) => p.returnRequestId === r.request.id),
  }));
}

export async function createReturnRequest(
  input: z.infer<typeof createReturnRequestSchema>,
  ctx: {
    initiatedBy: "customer" | "admin";
    actorId: string;
    customerId?: string | null;
    customerPhone?: string | null;
    ipAddress?: string;
  }
) {
  const settings = await getStoreSettings();

  return withTransaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    if (ctx.initiatedBy === "customer") {
      const matchesCustomerId =
        Boolean(ctx.customerId && order.customerId && order.customerId === ctx.customerId);
      const matchesPhone =
        Boolean(
          ctx.customerPhone &&
            order.customerPhone &&
            order.customerPhone === ctx.customerPhone
        );
      if (!matchesCustomerId && !matchesPhone) {
        throw new AppError(
          "You do not have permission to request a return for this order",
          403,
          "FORBIDDEN"
        );
      }

      if (order.orderStatus !== "delivered" || !order.deliveredAt) {
        throw new AppError(
          "Only delivered orders are eligible for customer return/exchange requests",
          400,
          "ORDER_NOT_DELIVERED"
        );
      }
      const deadline = new Date(
        order.deliveredAt.getTime() + settings.returnWindowDays * 24 * 60 * 60 * 1000
      );
      if (new Date() > deadline) {
        throw new AppError(
          `Return window of ${settings.returnWindowDays} days has expired`,
          400,
          "RETURN_WINDOW_EXPIRED"
        );
      }
    }

    const orderItemRows = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    const itemById = new Map(orderItemRows.map((row) => [row.id, row]));

    for (const reqItem of input.items) {
      const matched = itemById.get(reqItem.orderItemId);
      if (!matched) {
        throw new AppError(
          "Return item does not belong to this order",
          400,
          "INVALID_ORDER_ITEM"
        );
      }
      if (reqItem.quantity > matched.quantity) {
        throw new AppError(
          `Return quantity (${reqItem.quantity}) exceeds ordered quantity (${matched.quantity})`,
          400,
          "INVALID_RETURN_QUANTITY"
        );
      }
    }

    const [created] = await tx
      .insert(returnRequests)
      .values({
        orderId: order.id,
        requestType: input.requestType,
        initiatedBy: ctx.initiatedBy,
        status: "requested",
        reason: input.reason,
      })
      .returning();

    await tx.insert(returnItems).values(
      input.items.map((item) => ({
        returnRequestId: created!.id,
        orderItemId: item.orderItemId,
        quantity: item.quantity,
        restockItem: item.restockItem,
        exchangeVariantId: item.exchangeVariantId ?? null,
      }))
    );

    if (input.proofs.length > 0) {
      await tx.insert(returnProofs).values(
        input.proofs.map((p) => ({
          returnRequestId: created!.id,
          mediaType: p.mediaType,
          mediaUrl: p.mediaUrl,
          fileSizeBytes: p.fileSizeBytes,
        }))
      );
    }

    await writeAuditLog(tx, {
      actorType: ctx.initiatedBy === "admin" ? "staff" : "customer",
      actorId: ctx.actorId,
      action: "RETURN_REQUEST_CREATED",
      entityType: "return_request",
      entityId: created!.id,
      afterJson: {
        orderId: order.id,
        requestType: input.requestType,
        initiatedBy: ctx.initiatedBy,
        itemCount: input.items.length,
        proofCount: input.proofs.length,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return created!;
  });
}

/**
 * Resolves a return or exchange request (Section 3.3):
 * - Applies per-item `restock_item` toggle with `FOR UPDATE` locking.
 * - For `exchange`: generates a linked exchange order (`parent_order_id = original_order.id`)
 *   and calculates price difference between old and new variants.
 * - For refunds: gated by `store_settings.refundsEnabled`; supports ONLY `store_credit`
 *   (phone-linked wallet) or `manual_payout` (admin-recorded payout reference). Zero auto-payouts.
 */
export async function resolveReturnRequest(
  returnRequestId: string,
  input: z.infer<typeof resolveReturnRequestSchema>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const settings = await getStoreSettings();

  return withTransaction(async (tx) => {
    const [req] = await tx
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.id, returnRequestId))
      .limit(1);
    if (!req) {
      throw new AppError("Return request not found", 404, "NOT_FOUND");
    }

    if (req.status === "completed" || req.status === "rejected") {
      throw new AppError(
        `Return request is already ${req.status}`,
        400,
        "ALREADY_RESOLVED"
      );
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, req.orderId))
      .limit(1);
    if (!order) throw new AppError("Original order not found", 404, "NOT_FOUND");

    if (input.decision === "rejected") {
      const [rejected] = await tx
        .update(returnRequests)
        .set({ status: "rejected", resolvedAt: new Date() })
        .where(eq(returnRequests.id, req.id))
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "RETURN_REQUEST_REJECTED",
        entityType: "return_request",
        entityId: req.id,
        beforeJson: { status: req.status },
        afterJson: { status: "rejected" },
        ipAddress: ctx.ipAddress ?? null,
      });
      return { returnRequest: rejected! };
    }

    // Apply any per-item restock overrides
    if (input.restockOverrides) {
      for (const ov of input.restockOverrides) {
        await tx
          .update(returnItems)
          .set({ restockItem: ov.restockItem })
          .where(eq(returnItems.id, ov.returnItemId));
      }
    }

    const rItems = await tx
      .select()
      .from(returnItems)
      .where(eq(returnItems.returnRequestId, req.id));
    const origOrderItems = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    const origItemMap = new Map(origOrderItems.map((oi) => [oi.id, oi]));

    const defaultWh = await getDefaultWarehouse(tx);

    // 1. Restock only items where restockItem === true
    for (const ri of rItems) {
      if (!ri.restockItem) continue;
      const oi = origItemMap.get(ri.orderItemId);
      if (!oi) continue;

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
            availableQty: Number(row.available_qty) + ri.quantity,
            updatedAt: new Date(),
          })
          .where(eq(inventoryLevels.id, row.id));
      }
    }

    // 2. If exchange, generate linked exchange order & calculate price difference
    let exchangeOrderId: string | null = req.exchangeOrderId;
    let exchangePriceDiff = 0;

    if (req.requestType === "exchange" && !exchangeOrderId) {
      const exchangeVariantIds = rItems
        .map((ri) => ri.exchangeVariantId)
        .filter((id): id is string => Boolean(id));

      if (exchangeVariantIds.length > 0) {
        const newVariants = await tx
          .select({ variant: productVariants, product: products })
          .from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .where(inArray(productVariants.id, exchangeVariantIds));
        const newVarMap = new Map(newVariants.map((v) => [v.variant.id, v]));

        let returnedValue = 0;
        let newSubtotal = 0;
        const exchangeOrderItemsData = [];

        for (const ri of rItems) {
          const orig = origItemMap.get(ri.orderItemId);
          if (orig) {
            returnedValue += Number.parseFloat(orig.unitPrice) * ri.quantity;
          }
          if (!ri.exchangeVariantId) continue;
          const nv = newVarMap.get(ri.exchangeVariantId);
          if (!nv) continue;

          // Deduct stock for exchange variant
          await ensureInventoryLevel(tx, defaultWh.id, nv.variant.id, 0);
          const locked = await tx.execute(
            sql`SELECT id, available_qty FROM inventory_levels
                WHERE warehouse_id = ${defaultWh.id} AND variant_id = ${nv.variant.id}
                FOR UPDATE`
          );
          const row = locked.rows[0] as
            | { id: string; available_qty: number }
            | undefined;
          const avail = row ? Number(row.available_qty) : 0;
          if (!nv.variant.isPreorder && avail < ri.quantity) {
            throw new AppError(
              `Insufficient stock for exchange SKU ${nv.variant.sku}`,
              409,
              "INSUFFICIENT_EXCHANGE_STOCK"
            );
          }
          if (row) {
            await tx
              .update(inventoryLevels)
              .set({
                availableQty: Math.max(0, avail - ri.quantity),
                updatedAt: new Date(),
              })
              .where(eq(inventoryLevels.id, row.id));
          }

          const unitPrice = Number.parseFloat(nv.variant.price);
          const lineTotal = unitPrice * ri.quantity;
          newSubtotal += lineTotal;

          exchangeOrderItemsData.push({
            variantId: nv.variant.id,
            productTitleSnapshot: nv.product.title,
            variantLabelSnapshot:
              Object.entries(nv.variant.optionValuesJson)
                .map(([k, v]) => `${k}: ${v}`)
                .join(" / ") || "Default",
            skuSnapshot: nv.variant.sku,
            quantity: ri.quantity,
            unitPrice: nv.variant.price,
            costPriceSnapshot: nv.variant.costPrice,
            lineTotal: toNumericString(lineTotal),
          });
        }

        exchangePriceDiff =
          Math.round((newSubtotal - returnedValue) * 100) / 100;
        const payableDiff = Math.max(0, exchangePriceDiff);
        const exOrderNumber = `EXC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

        const [exOrder] = await tx
          .insert(orders)
          .values({
            orderNumber: exOrderNumber,
            customerId: order.customerId,
            customerPhone: order.customerPhone,
            customerName: order.customerName,
            shippingAddressJson: order.shippingAddressJson,
            shippingZoneId: order.shippingZoneId,
            subtotalAmount: toNumericString(newSubtotal),
            discountAmount: toNumericString(Math.min(newSubtotal, returnedValue)),
            shippingFee: "0.00",
            totalAmount: toNumericString(payableDiff),
            paymentMethod: "cod",
            paymentStatus: payableDiff === 0 ? "paid" : "unpaid",
            orderStatus: "confirmed",
            parentOrderId: order.id,
          })
          .returning();

        if (exchangeOrderItemsData.length > 0) {
          await tx.insert(orderItems).values(
            exchangeOrderItemsData.map((d) => ({
              orderId: exOrder!.id,
              ...d,
            }))
          );
        }

        exchangeOrderId = exOrder!.id;

        await tx
          .update(orders)
          .set({ orderStatus: "exchanged", updatedAt: new Date() })
          .where(eq(orders.id, order.id));
      }
    }

    // 3. Manual Refund handling (Zero automatic gateway payouts)
    let refundAmountStr: string | null = null;
    if (input.refundMethod && input.refundAmount && input.refundAmount > 0) {
      if (!settings.refundsEnabled) {
        throw new AppError(
          "Refunds are currently disabled in Store Settings",
          403,
          "REFUNDS_DISABLED"
        );
      }
      refundAmountStr = toNumericString(input.refundAmount);

      if (input.refundMethod === "store_credit") {
        await mutateWalletInTx(tx, {
          phone: order.customerPhone,
          customerId: order.customerId,
          currencyType: "credit",
          deltaAmount: input.refundAmount,
          reasonType: "refund_credit",
          referenceId: req.id,
          note: `Refund store credit for ${order.orderNumber}`,
          actorType: "staff",
          actorId: ctx.staffUserId,
          ipAddress: ctx.ipAddress ?? null,
        });
      } else if (input.refundMethod === "manual_payout") {
        if (!input.payoutReference?.trim()) {
          throw new AppError(
            "payoutReference (e.g. bKash/Nagad/Bank txn ID) is required for manual_payout",
            400,
            "PAYOUT_REFERENCE_REQUIRED"
          );
        }
      }

      const orderTotal = Number.parseFloat(order.totalAmount);
      const nextPayStatus =
        input.refundAmount >= orderTotal ? "refunded" : "partially_refunded";

      await tx
        .update(orders)
        .set({
          orderStatus: req.requestType === "return" ? "returned" : order.orderStatus,
          paymentStatus: nextPayStatus,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "REFUND_ISSUED",
        entityType: "return_request",
        entityId: req.id,
        afterJson: {
          orderId: order.id,
          refundMethod: input.refundMethod,
          refundAmount: refundAmountStr,
          payoutReference: input.payoutReference ?? null,
        },
        ipAddress: ctx.ipAddress ?? null,
      });
    }

    const [updatedReq] = await tx
      .update(returnRequests)
      .set({
        status: input.decision,
        refundMethod: input.refundMethod ?? req.refundMethod,
        refundAmount: refundAmountStr ?? req.refundAmount,
        payoutReference: input.payoutReference ?? req.payoutReference,
        exchangeOrderId,
        resolvedAt: new Date(),
      })
      .where(eq(returnRequests.id, req.id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: `RETURN_REQUEST_${input.decision.toUpperCase()}`,
      entityType: "return_request",
      entityId: req.id,
      beforeJson: { status: req.status },
      afterJson: {
        status: updatedReq!.status,
        exchangeOrderId,
        exchangePriceDiff,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return {
      returnRequest: updatedReq!,
      exchangeOrderId,
      exchangePriceDiff,
    };
  });
}
