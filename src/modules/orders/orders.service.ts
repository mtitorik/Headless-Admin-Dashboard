import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import {
  courierShipments,
  inventoryLevels,
  orderItems,
  orders,
  returnRequests,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";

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

  return filtered.map((o) => ({
    ...o,
    items: items.filter((i) => i.orderId === o.id),
    shipments: shipments.filter((s) => s.orderId === o.id),
  }));
}

export async function getOrderDetailById(orderId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

  const [items, shipments, returns] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
    db
      .select()
      .from(courierShipments)
      .where(eq(courierShipments.orderId, order.id)),
    db
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.orderId, order.id)),
  ]);

  return {
    ...order,
    items,
    shipments,
    returns,
  };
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
  return withTransaction(async (tx) => {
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
  return withTransaction(async (tx) => {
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
}
