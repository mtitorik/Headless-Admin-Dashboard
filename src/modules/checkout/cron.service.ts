import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { withTransaction } from "@/db";
import {
  carts,
  inventoryLevels,
  orders,
  stockReservations,
  wishlists,
} from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";

/**
 * Releases expired X-minute checkout stock reservations, auto-cancels unpaid
 * `pending_delivery_fee` / `pending` orders, and purges stale 30-day guest
 * carts and wishlists.
 */
export async function runReservationExpiryAndCleanup() {
  const now = new Date();
  const staleGuestCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  return withTransaction(async (tx) => {
    // 1. Find all expired active reservations
    const expired = await tx
      .select()
      .from(stockReservations)
      .where(
        and(
          eq(stockReservations.status, "active"),
          lte(stockReservations.expiresAt, now)
        )
      );

    const affectedOrderIds = new Set<string>();

    for (const res of expired) {
      const locked = await tx.execute(
        sql`SELECT id, available_qty, reserved_qty
            FROM inventory_levels
            WHERE warehouse_id = ${res.warehouseId} AND variant_id = ${res.variantId}
            FOR UPDATE`
      );

      const row = locked.rows[0] as
        | { id: string; available_qty: number; reserved_qty: number }
        | undefined;

      if (row) {
        await tx
          .update(inventoryLevels)
          .set({
            availableQty: Number(row.available_qty) + res.quantity,
            reservedQty: Math.max(0, Number(row.reserved_qty) - res.quantity),
            updatedAt: now,
          })
          .where(eq(inventoryLevels.id, row.id));
      }

      await tx
        .update(stockReservations)
        .set({ status: "expired", updatedAt: now })
        .where(eq(stockReservations.id, res.id));

      if (res.orderId) {
        affectedOrderIds.add(res.orderId);
      }
    }

    // 2. Cancel linked pending_delivery_fee / pending orders
    let cancelledOrdersCount = 0;
    if (affectedOrderIds.size > 0) {
      const orderIds = Array.from(affectedOrderIds);
      const pendingOrders = await tx
        .select()
        .from(orders)
        .where(
          and(
            inArray(orders.id, orderIds),
            inArray(orders.orderStatus, ["pending_delivery_fee", "pending"])
          )
        );

      for (const ord of pendingOrders) {
        await tx
          .update(orders)
          .set({ orderStatus: "cancelled", updatedAt: now })
          .where(eq(orders.id, ord.id));

        await writeAuditLog(tx, {
          actorType: "system",
          actorId: "cron",
          action: "ORDER_AUTO_CANCELLED_EXPIRED_RESERVATION",
          entityType: "order",
          entityId: ord.id,
          beforeJson: { orderStatus: ord.orderStatus },
          afterJson: { orderStatus: "cancelled" },
        });
        cancelledOrdersCount++;
      }
    }

    // 3. Purge stale 30-day guest carts and wishlists
    const purgedCarts = await tx
      .delete(carts)
      .where(and(isNull(carts.customerId), lte(carts.updatedAt, staleGuestCutoff)))
      .returning({ id: carts.id });

    const purgedWishlists = await tx
      .delete(wishlists)
      .where(
        and(isNull(wishlists.customerId), lte(wishlists.updatedAt, staleGuestCutoff))
      )
      .returning({ id: wishlists.id });

    return {
      expiredReservationsCount: expired.length,
      cancelledOrdersCount,
      purgedGuestCartsCount: purgedCarts.length,
      purgedGuestWishlistsCount: purgedWishlists.length,
      ranAt: now.toISOString(),
    };
  });
}
