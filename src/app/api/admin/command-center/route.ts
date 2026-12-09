import { desc, sql } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  DASHBOARD_WIDGET_REGISTRY,
  type DashboardWidgetId,
} from "@/lib/dashboard-layout";
import { getOrSetCache } from "@/lib/ttl-cache";
import {
  getAnalyticsOverview,
  type AnalyticsSection,
} from "@/modules/analytics/analytics.service";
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

const VALID_WIDGET_IDS = new Set<string>(
  DASHBOARD_WIDGET_REGISTRY.map((w) => w.id)
);

const COMMAND_CENTER_TTL_MS = 30_000;

function parseRequestedWidgets(param: string | null): Set<DashboardWidgetId> | null {
  if (!param) return null;
  const ids = param
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is DashboardWidgetId => VALID_WIDGET_IDS.has(s));
  return new Set(ids);
}

function resolveAnalyticsSections(
  widgets: Set<DashboardWidgetId> | null
): AnalyticsSection[] | undefined {
  if (!widgets) return undefined; // load all when no filter specified

  const sections = new Set<AnalyticsSection>();
  const hasAny = (...ids: DashboardWidgetId[]) => ids.some((id) => widgets.has(id));

  if (
    hasAny(
      "kpi_sales",
      "kpi_profit",
      "action_queue",
      "revenue_profit_breakdown",
      "order_status_pipeline",
      "orders_aov_chart",
      "payment_zone_mix"
    )
  ) {
    sections.add("profitability");
  }
  if (hasAny("kpi_views", "conversion_funnel", "wishlist_insights")) {
    sections.add("funnel");
  }
  if (hasAny("conversion_funnel", "wishlist_insights")) {
    sections.add("dailyTrend");
  }
  if (hasAny("top_performers")) {
    sections.add("topPerformers");
  }
  if (hasAny("wishlist_insights")) {
    sections.add("wishlists");
  }
  if (hasAny("abandoned_carts")) {
    sections.add("carts");
  }
  if (hasAny("payment_zone_mix")) {
    sections.add("zones");
  }
  if (hasAny("customer_loyalty")) {
    sections.add("customerLoyalty");
  }
  if (hasAny("traffic_overview")) {
    sections.add("traffic");
  }

  return Array.from(sections);
}

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "analytics", action: "read" });
    const sp = req.nextUrl.searchParams;
    const daysParam = Number(sp.get("days") ?? "30");
    const days = Number.isFinite(daysParam)
      ? Math.min(Math.max(1, Math.round(daysParam)), 365)
      : 30;
    const forceFresh = sp.get("fresh") === "1";
    const widgetSet = parseRequestedWidgets(sp.get("widgets"));

    const widgetKey = widgetSet
      ? Array.from(widgetSet).sort().join(",") || "none"
      : "all";
    const cacheKey = `command-center:${days}:${widgetKey}`;

    const payload = await getOrSetCache(
      cacheKey,
      COMMAND_CENTER_TTL_MS,
      async () => {
        const now = new Date();
        const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
        const hasAny = (...ids: DashboardWidgetId[]) =>
          !widgetSet || ids.some((id) => widgetSet.has(id));

        const needsOps = hasAny(
          "action_queue",
          "kpi_delivery",
          "low_stock_watchlist"
        );
        const needsHealth = hasAny("kpi_delivery", "fulfillment_health");
        const needsKpiTrends = hasAny(
          "kpi_sales",
          "kpi_profit",
          "kpi_views",
          "kpi_delivery"
        );
        const needsRecentOrders = hasAny("recent_orders");
        const sections = resolveAnalyticsSections(widgetSet);

        const emptyRows = { rows: [] as Record<string, unknown>[] };

        const [
          settings,
          analytics,
          opsAndHealthRows,
          miscCountsRows,
          kpiTrendRows,
          recentOrderRows,
        ] = await Promise.all([
          getStoreSettings(),
          getAnalyticsOverview({ days, sections, forceFresh }),
          // Consolidated single scan of `orders` for operational + health counts
          needsOps || needsHealth
            ? db.execute(sql`
                SELECT
                  COUNT(*) FILTER (WHERE order_status IN ('pending', 'confirmed', 'packed'))::int AS unbooked_orders,
                  COUNT(*) FILTER (WHERE order_status = 'pending_restock_inspection')::int AS pending_rto,
                  COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_count,
                  COUNT(*) FILTER (WHERE order_status IN ('delivered', 'returned', 'pending_restock_inspection'))::int AS terminal_shipped_count,
                  COUNT(*) FILTER (WHERE order_status IN ('returned', 'pending_restock_inspection'))::int AS rto_count,
                  COUNT(DISTINCT customer_phone) FILTER (WHERE order_status != 'cancelled')::int AS unique_buyers,
                  COUNT(DISTINCT customer_phone) FILTER (
                    WHERE order_status != 'cancelled'
                      AND customer_phone IN (
                        SELECT customer_phone FROM orders WHERE order_status != 'cancelled' GROUP BY customer_phone HAVING COUNT(*) > 1
                      )
                  )::int AS repeat_buyers
                FROM orders
              `)
            : Promise.resolve(emptyRows),
          // Consolidated single round-trip for remaining operational counters
          needsOps
            ? db.execute(sql`
                SELECT
                  (SELECT COUNT(*)::int FROM stock_reservations WHERE status = 'active' AND expires_at > ${now}) AS active_locks,
                  (SELECT COUNT(*)::int FROM return_requests WHERE status = 'requested') AS pending_returns,
                  (SELECT COUNT(*)::int FROM product_reviews WHERE status = 'pending') AS pending_reviews,
                  (
                    SELECT COUNT(*)::int
                    FROM inventory_levels il
                    INNER JOIN product_variants pv ON pv.id = il.variant_id
                    INNER JOIN products p ON p.id = pv.product_id
                    WHERE pv.is_active = true AND p.is_active = true
                      AND pv.is_preorder = false AND p.is_preorder = false
                      AND il.available_qty <= 0
                  ) AS out_of_stock,
                  (
                    SELECT COUNT(*)::int
                    FROM inventory_levels
                    WHERE available_qty > 0 AND available_qty <= low_stock_threshold
                  ) AS low_stock,
                  (SELECT COUNT(*)::int FROM offers WHERE is_active = true AND ends_at > ${now} AND ends_at <= ${in48Hours}) AS expiring_offers,
                  (SELECT COUNT(*)::int FROM coupons WHERE is_active = true AND ends_at > ${now} AND ends_at <= ${in48Hours}) AS expiring_coupons
              `)
            : Promise.resolve(emptyRows),
          needsKpiTrends
            ? (() => {
                const lookbackDays = Math.max(0, days - 1);
                return db.execute(sql`
                WITH days AS (
                  SELECT generate_series(
                    CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day'),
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
                  WHERE o.created_at >= CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day')
                  GROUP BY 1
                ),
                daily_margin AS (
                  SELECT
                    o.created_at::date AS day,
                    COALESCE(SUM(oi.line_total::numeric - (oi.cost_price_snapshot::numeric * oi.quantity)), 0) AS gross_profit
                  FROM order_items oi
                  INNER JOIN orders o ON o.id = oi.order_id
                  WHERE o.created_at >= CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day')
                    AND o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
                  GROUP BY 1
                ),
                daily_ads AS (
                  SELECT
                    spend_date::date AS day,
                    COALESCE(SUM(amount::numeric), 0) AS ad_spend
                  FROM ad_spend_logs
                  WHERE spend_date >= CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day')
                  GROUP BY 1
                ),
                daily_views AS (
                  SELECT
                    created_at::date AS day,
                    COUNT(*) FILTER (WHERE event_type = 'product_view')::int AS views
                  FROM analytics_events
                  WHERE created_at >= CURRENT_DATE - (${lookbackDays} * INTERVAL '1 day')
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
              `);
              })()
            : Promise.resolve(emptyRows),
          needsRecentOrders
            ? db
                .select({
                  id: orders.id,
                  orderNumber: orders.orderNumber,
                  customerName: orders.customerName,
                  customerPhone: orders.customerPhone,
                  totalAmount: orders.totalAmount,
                  paymentMethod: orders.paymentMethod,
                  orderStatus: orders.orderStatus,
                  createdAt: orders.createdAt,
                })
                .from(orders)
                .orderBy(desc(orders.createdAt))
                .limit(8)
            : Promise.resolve([]),
        ]);

        const oh = (opsAndHealthRows.rows[0] ?? {}) as {
          unbooked_orders?: number;
          pending_rto?: number;
          delivered_count?: number;
          terminal_shipped_count?: number;
          rto_count?: number;
          unique_buyers?: number;
          repeat_buyers?: number;
        };
        const mc = (miscCountsRows.rows[0] ?? {}) as {
          active_locks?: number;
          pending_returns?: number;
          pending_reviews?: number;
          out_of_stock?: number;
          low_stock?: number;
          expiring_offers?: number;
          expiring_coupons?: number;
        };

        const deliveredCount = Number(oh.delivered_count ?? 0);
        const terminalShipped = Number(oh.terminal_shipped_count ?? 0);
        const rtoCount = Number(oh.rto_count ?? 0);
        const uniqueBuyers = Number(oh.unique_buyers ?? 0);
        const repeatBuyers = Number(oh.repeat_buyers ?? 0);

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
                Math.min(100, (repeatBuyers / uniqueBuyers) * 100).toFixed(1)
              )
            : 0;

        const unbookedOrders = Number(oh.unbooked_orders ?? 0);
        const pendingRto = Number(oh.pending_rto ?? 0);
        const activeStockLocks = Number(mc.active_locks ?? 0);
        const pendingReturns = Number(mc.pending_returns ?? 0);
        const pendingReviews = Number(mc.pending_reviews ?? 0);
        const outOfStockVariants = Number(mc.out_of_stock ?? 0);
        const lowStockVariants = Number(mc.low_stock ?? 0);
        const expiringOffers = Number(mc.expiring_offers ?? 0);
        const expiringCoupons = Number(mc.expiring_coupons ?? 0);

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

        return {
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
          recentOrders: recentOrderRows.map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            customerName: o.customerName,
            customerPhone: o.customerPhone,
            totalAmount: o.totalAmount,
            paymentMethod: o.paymentMethod,
            orderStatus: o.orderStatus,
            createdAt: o.createdAt.toISOString(),
          })),
        };
      },
      { forceFresh }
    );

    return ok(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
