import { and, count, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import {
  coupons,
  inventoryLevels,
  offers,
  orders,
  productReviews,
  products,
  productVariants,
  returnRequests,
  stockReservations,
} from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getAnalyticsOverview } from "@/modules/analytics/analytics.service";
import { getStoreSettings } from "@/modules/cms/cms.service";

export interface AttentionItem {
  id: string;
  severity: "critical" | "high" | "medium";
  title: string;
  detail: string;
  count: number;
  actionLabel: string;
  href: string;
}

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "analytics", action: "read" });
    const daysParam = Number(req.nextUrl.searchParams.get("days") ?? "30");
    const days = Number.isFinite(daysParam) ? daysParam : 30;
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const [
      settings,
      analytics,
      activeLocksRows,
      unbookedRows,
      rtoRows,
      pendingReturnRows,
      pendingReviewRows,
      outOfStockRows,
      lowStockRows,
      expiringOffersRows,
      expiringCouponsRows,
      healthRows,
      kpiTrendRows,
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
        .where(inArray(orders.orderStatus, ["pending", "confirmed", "packed"])),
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
        .from(productReviews)
        .where(eq(productReviews.status, "pending")),
      db
        .select({ value: count() })
        .from(inventoryLevels)
        .innerJoin(
          productVariants,
          eq(inventoryLevels.variantId, productVariants.id)
        )
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(
          and(
            eq(productVariants.isActive, true),
            eq(products.isActive, true),
            eq(productVariants.isPreorder, false),
            eq(products.isPreorder, false),
            lte(inventoryLevels.availableQty, 0)
          )
        ),
      db
        .select({ value: count() })
        .from(inventoryLevels)
        .where(
          and(
            gt(inventoryLevels.availableQty, 0),
            lte(inventoryLevels.availableQty, inventoryLevels.lowStockThreshold)
          )
        ),
      db
        .select({ value: count() })
        .from(offers)
        .where(
          and(
            eq(offers.isActive, true),
            gt(offers.endsAt, now),
            lte(offers.endsAt, in48Hours)
          )
        ),
      db
        .select({ value: count() })
        .from(coupons)
        .where(
          and(
            eq(coupons.isActive, true),
            gt(coupons.endsAt, now),
            lte(coupons.endsAt, in48Hours)
          )
        ),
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
      db.execute(sql`
        WITH days AS (
          SELECT generate_series(
            CURRENT_DATE - INTERVAL '29 days',
            CURRENT_DATE,
            INTERVAL '1 day'
          )::date AS day
        ),
        daily_orders AS (
          SELECT
            o.created_at::date AS day,
            COALESCE(SUM(o.total_amount::numeric) FILTER (
              WHERE o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
            ), 0) AS sales,
            COUNT(*) FILTER (WHERE o.order_status = 'delivered')::int AS delivered_count,
            COUNT(*) FILTER (WHERE o.order_status IN ('delivered', 'returned', 'pending_restock_inspection'))::int AS terminal_count
          FROM orders o
          WHERE o.created_at >= CURRENT_DATE - INTERVAL '29 days'
          GROUP BY 1
        ),
        daily_margin AS (
          SELECT
            o.created_at::date AS day,
            COALESCE(SUM(oi.line_total::numeric - (oi.cost_price_snapshot::numeric * oi.quantity)), 0) AS gross_profit
          FROM order_items oi
          INNER JOIN orders o ON o.id = oi.order_id
          WHERE o.created_at >= CURRENT_DATE - INTERVAL '29 days'
            AND o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
          GROUP BY 1
        ),
        daily_ads AS (
          SELECT
            spend_date::date AS day,
            COALESCE(SUM(amount::numeric), 0) AS ad_spend
          FROM ad_spend_logs
          WHERE spend_date >= CURRENT_DATE - INTERVAL '29 days'
          GROUP BY 1
        ),
        daily_views AS (
          SELECT
            created_at::date AS day,
            COUNT(*) FILTER (WHERE event_type = 'product_view')::int AS views
          FROM analytics_events
          WHERE created_at >= CURRENT_DATE - INTERVAL '29 days'
          GROUP BY 1
        )
        SELECT
          d.day::text AS date,
          COALESCE(do2.sales, 0)::float8 AS sales,
          (COALESCE(dm.gross_profit, 0) - COALESCE(da.ad_spend, 0))::float8 AS profit,
          COALESCE(dv.views, 0)::int AS views,
          CASE
            WHEN COALESCE(do2.terminal_count, 0) > 0
              THEN ROUND((do2.delivered_count::numeric / do2.terminal_count::numeric) * 100, 1)::float8
            ELSE 100::float8
          END AS delivery_rate
        FROM days d
        LEFT JOIN daily_orders do2 ON do2.day = d.day
        LEFT JOIN daily_margin dm ON dm.day = d.day
        LEFT JOIN daily_ads da ON da.day = d.day
        LEFT JOIN daily_views dv ON dv.day = d.day
        ORDER BY d.day ASC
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
    const pendingReviews = pendingReviewRows[0]?.value ?? 0;
    const outOfStockVariants = outOfStockRows[0]?.value ?? 0;
    const lowStockVariants = lowStockRows[0]?.value ?? 0;
    const expiringOffers = expiringOffersRows[0]?.value ?? 0;
    const expiringCoupons = expiringCouponsRows[0]?.value ?? 0;
    const activeStockLocks = activeLocksRows[0]?.value ?? 0;

    // Build dynamic priority-sorted attention items (zero-noise: omit 0-count items)
    const attentionItems: AttentionItem[] = [];
    const netProfitNum = Number(analytics.profitability.netProfit ?? 0);

    if (outOfStockVariants > 0) {
      attentionItems.push({
        id: "out_of_stock",
        severity: "critical",
        title: `${outOfStockVariants} variant${outOfStockVariants === 1 ? "" : "s"} out of stock`,
        detail: "Active storefront SKUs at 0 units cannot be ordered.",
        count: outOfStockVariants,
        actionLabel: "Restock Now",
        href: "/admin/catalog?tab=products&low_stock=1",
      });
    }

    if (netProfitNum < 0) {
      attentionItems.push({
        id: "negative_profit",
        severity: "critical",
        title: `Net profit is negative (${settings.currencySymbol}${analytics.profitability.netProfit})`,
        detail: "Ad spend, shipping losses, or discounts exceed gross margin.",
        count: 1,
        actionLabel: "Inspect Breakdown",
        href: "/admin/analytics",
      });
    }

    if (unbookedOrders > 0) {
      attentionItems.push({
        id: "unbooked_orders",
        severity: "high",
        title: `${unbookedOrders} order${unbookedOrders === 1 ? "" : "s"} awaiting dispatch`,
        detail: "Confirmed or packed orders ready for 1-click courier booking.",
        count: unbookedOrders,
        actionLabel: "Dispatch Orders",
        href: "/admin/orders?status=confirmed",
      });
    }

    if (pendingRto > 0) {
      attentionItems.push({
        id: "pending_rto",
        severity: "high",
        title: `${pendingRto} RTO parcel${pendingRto === 1 ? " needs" : "s need"} inspection`,
        detail: "Verify returned items before restocking.",
        count: pendingRto,
        actionLabel: "Inspect",
        href: "/admin/orders?status=pending_restock_inspection",
      });
    }

    if (pendingReturns > 0) {
      attentionItems.push({
        id: "pending_returns",
        severity: "high",
        title: `${pendingReturns} return / exchange request${pendingReturns === 1 ? "" : "s"}`,
        detail: "Review customer proofs.",
        count: pendingReturns,
        actionLabel: "Review",
        href: "/admin/returns",
      });
    }

    if (lowStockVariants > 0) {
      attentionItems.push({
        id: "low_stock",
        severity: "medium",
        title: `${lowStockVariants} variant${lowStockVariants === 1 ? "" : "s"} low on stock`,
        detail: "At or below low-stock threshold.",
        count: lowStockVariants,
        actionLabel: "Restock",
        href: "/admin/catalog?tab=products&low_stock=1",
      });
    }

    if (pendingReviews > 0) {
      attentionItems.push({
        id: "pending_reviews",
        severity: "medium",
        title: `${pendingReviews} product review${pendingReviews === 1 ? "" : "s"} pending`,
        detail: "Awaiting moderation.",
        count: pendingReviews,
        actionLabel: "Moderate",
        href: "/admin/catalog?tab=reviews",
      });
    }

    if (expiringOffers > 0) {
      attentionItems.push({
        id: "expiring_offers",
        severity: "medium",
        title: `${expiringOffers} offer${expiringOffers === 1 ? "" : "s"} expiring within 48h`,
        detail: "Extend or replace ending promotional campaigns.",
        count: expiringOffers,
        actionLabel: "View Offers",
        href: "/admin/offers",
      });
    }

    if (expiringCoupons > 0) {
      attentionItems.push({
        id: "expiring_coupons",
        severity: "medium",
        title: `${expiringCoupons} coupon${expiringCoupons === 1 ? "" : "s"} expiring within 48h`,
        detail: "Check promo code end dates and remaining usage caps.",
        count: expiringCoupons,
        actionLabel: "View Coupons",
        href: "/admin/offers?tab=coupons",
      });
    }

    return ok({
      generatedAt: now.toISOString(),
      store: {
        storeName: settings.storeName,
        currencyCode: settings.currencyCode,
        currencySymbol: settings.currencySymbol,
        stockReservationMinutes: settings.stockReservationMinutes,
      },
      analytics,
      attentionItems,
      operations: {
        activeStockLocks,
        unbookedOrders,
        pendingRto,
        pendingReturns,
        pendingReviews,
        outOfStockVariants,
        lowStockVariants,
        actionRequiredTotal:
          unbookedOrders + pendingRto + pendingReturns + outOfStockVariants,
      },
      health: {
        deliverySuccessPct,
        rtoRatePct,
        repeatBuyerPct,
      },
      kpiDailyTrends: (
        kpiTrendRows.rows as Array<{
          date: string;
          sales: number;
          profit: number;
          views: number;
          delivery_rate: number;
        }>
      ).map((r) => ({
        date: String(r.date),
        sales: Number(r.sales ?? 0),
        profit: Number(r.profit ?? 0),
        views: Number(r.views ?? 0),
        deliveryRate: Number(r.delivery_rate ?? 100),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
