import { and, count, eq, gt, lte, sql } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import {
  inventoryLevels,
  orders,
  returnRequests,
  stockReservations,
} from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getAnalyticsOverview } from "@/modules/analytics/analytics.service";
import { getStoreSettings } from "@/modules/cms/cms.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req);
    const daysParam = Number(req.nextUrl.searchParams.get("days") ?? "30");
    const days = Number.isFinite(daysParam) ? daysParam : 30;
    const now = new Date();

    const [
      settings,
      analytics,
      activeLocksRows,
      unbookedRows,
      rtoRows,
      pendingReturnRows,
      lowStockRows,
      healthRows,
    ] = await Promise.all([
      getStoreSettings(),
      getAnalyticsOverview(days),
      db
        .select({ value: count() })
        .from(stockReservations)
        .where(
          and(
            eq(stockReservations.status, "active"),
            gt(stockReservations.expiresAt, now)
          )
        ),
      db
        .select({ value: count() })
        .from(orders)
        .where(eq(orders.orderStatus, "confirmed")),
      db
        .select({ value: count() })
        .from(orders)
        .where(eq(orders.orderStatus, "pending_restock_inspection")),
      db
        .select({ value: count() })
        .from(returnRequests)
        .where(eq(returnRequests.status, "requested")),
      db
        .select({ value: count() })
        .from(inventoryLevels)
        .where(lte(inventoryLevels.availableQty, inventoryLevels.lowStockThreshold)),
      db.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_count,
          COUNT(*) FILTER (WHERE order_status IN ('delivered', 'returned', 'pending_restock_inspection'))::int AS terminal_shipped_count,
          COUNT(*) FILTER (WHERE order_status IN ('returned', 'pending_restock_inspection'))::int AS rto_count,
          COUNT(DISTINCT customer_phone)::int AS unique_buyers,
          COUNT(*) FILTER (WHERE customer_phone IN (
            SELECT customer_phone FROM orders GROUP BY customer_phone HAVING COUNT(*) > 1
          ))::int AS repeat_orders
        FROM orders
        WHERE order_status != 'cancelled'
      `),
    ]);

    const h = (healthRows.rows[0] ?? {}) as {
      delivered_count?: number;
      terminal_shipped_count?: number;
      rto_count?: number;
      unique_buyers?: number;
      repeat_orders?: number;
    };

    const deliveredCount = Number(h.delivered_count ?? 0);
    const terminalShipped = Number(h.terminal_shipped_count ?? 0);
    const rtoCount = Number(h.rto_count ?? 0);
    const uniqueBuyers = Number(h.unique_buyers ?? 0);
    const repeatOrders = Number(h.repeat_orders ?? 0);

    const deliverySuccessPct =
      terminalShipped > 0
        ? Number(((deliveredCount / terminalShipped) * 100).toFixed(1))
        : 100;
    const rtoRatePct =
      terminalShipped > 0
        ? Number(((rtoCount / terminalShipped) * 100).toFixed(1))
        : 0;
    const repeatBuyerPct =
      uniqueBuyers > 0
        ? Number(
            Math.min(100, (repeatOrders / Math.max(1, uniqueBuyers)) * 50).toFixed(1)
          )
        : 0;

    const unbookedOrders = unbookedRows[0]?.value ?? 0;
    const pendingRto = rtoRows[0]?.value ?? 0;
    const pendingReturns = pendingReturnRows[0]?.value ?? 0;
    const lowStockVariants = lowStockRows[0]?.value ?? 0;
    const activeStockLocks = activeLocksRows[0]?.value ?? 0;

    return ok({
      store: {
        storeName: settings.storeName,
        currencyCode: settings.currencyCode,
        currencySymbol: settings.currencySymbol,
        stockReservationMinutes: settings.stockReservationMinutes,
      },
      analytics,
      operations: {
        activeStockLocks,
        unbookedOrders,
        pendingRto,
        pendingReturns,
        lowStockVariants,
        actionRequiredTotal: unbookedOrders + pendingRto + pendingReturns,
      },
      health: {
        deliverySuccessPct,
        rtoRatePct,
        repeatBuyerPct,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
