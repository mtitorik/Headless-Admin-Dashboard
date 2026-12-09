import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  adSpendLogs,
  analyticsEvents,
  coupons,
  offers,
  orderItems,
  orders,
  products,
  returnRequests,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { getOrSetCache, invalidateCache } from "@/lib/ttl-cache";
import { toNumericString } from "@/lib/utils";

const BOT_UA_PATTERN =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|mediapartners|headless|phantom|puppeteer|playwright|selenium|curl|wget|python-requests|scrapy|axios|node-fetch|postman|insomnia|lighthouse|pagespeed|ahrefs|semrush|mj12bot|dotbot|yandex|baiduspider|duckduckbot/i;

export const analyticsEventInputSchema = z.object({
  eventType: z.enum([
    "product_impression",
    "product_view",
    "wishlist_add",
    "cart_add",
    "checkout_start",
    "purchase",
  ]),
  productId: z.string().uuid().nullable().optional(),
  variantId: z.string().uuid().nullable().optional(),
  orderId: z.string().uuid().nullable().optional(),
  sessionId: z.string().min(6).max(128),
  utmSource: z.string().max(120).nullable().optional(),
  utmCampaign: z.string().max(180).nullable().optional(),
});

export const adSpendCreateSchema = z.object({
  spendDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  channel: z.string().min(1).max(100),
  campaignName: z.string().max(180).nullable().optional(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? toNumericString(v) : v.trim()))
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "Must be a non-negative amount"),
  notes: z.string().max(500).nullable().optional(),
});

/**
 * Drops events from known crawlers/bots or missing browser signatures.
 */
export function isLikelyBotRequest(
  userAgent: string | null,
  acceptLanguage: string | null
): boolean {
  if (!userAgent || userAgent.trim().length < 12) return true;
  if (BOT_UA_PATTERN.test(userAgent)) return true;
  if (!acceptLanguage || acceptLanguage.trim().length === 0) return true;
  return false;
}

/**
 * Ingests storefront analytics events with bot filtering and 30-minute rolling
 * deduplication for `product_impression` and `product_view`.
 */
export async function ingestAnalyticsEvents(params: {
  events: Array<z.infer<typeof analyticsEventInputSchema>>;
  customerId?: string | null;
  userAgent: string | null;
  acceptLanguage: string | null;
}) {
  if (isLikelyBotRequest(params.userAgent, params.acceptLanguage)) {
    return {
      accepted: 0,
      deduplicated: 0,
      droppedAsBot: params.events.length,
    };
  }

  let accepted = 0;
  let deduplicated = 0;
  const dedupeCutoff = new Date(Date.now() - 30 * 60 * 1000);

  for (const ev of params.events) {
    if (
      (ev.eventType === "product_impression" || ev.eventType === "product_view") &&
      ev.productId
    ) {
      const [existing] = await db
        .select({ id: analyticsEvents.id })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.sessionId, ev.sessionId),
            eq(analyticsEvents.productId, ev.productId),
            eq(analyticsEvents.eventType, ev.eventType),
            gte(analyticsEvents.createdAt, dedupeCutoff)
          )
        )
        .limit(1);

      if (existing) {
        deduplicated++;
        continue;
      }
    }

    await db.insert(analyticsEvents).values({
      eventType: ev.eventType,
      productId: ev.productId ?? null,
      variantId: ev.variantId ?? null,
      orderId: ev.orderId ?? null,
      sessionId: ev.sessionId,
      customerId: params.customerId ?? null,
      utmSource: ev.utmSource ?? null,
      utmCampaign: ev.utmCampaign ?? null,
    });
    accepted++;
  }

  return {
    accepted,
    deduplicated,
    droppedAsBot: 0,
  };
}

// ---------- Ad Spend Logs ----------

export async function listAdSpendLogs(days = 90) {
  const safeDays = Math.min(Math.max(1, days), 3650);
  const cutoffDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return db
    .select()
    .from(adSpendLogs)
    .where(gte(adSpendLogs.spendDate, cutoffDate))
    .orderBy(desc(adSpendLogs.spendDate), desc(adSpendLogs.createdAt))
    .limit(1000);
}

export async function createAdSpendLog(
  input: z.infer<typeof adSpendCreateSchema>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const created = await withTransaction(async (tx) => {
    const [row] = await tx.insert(adSpendLogs).values(input).returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "AD_SPEND_LOGGED",
      entityType: "ad_spend_log",
      entityId: row!.id,
      afterJson: row as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return row!;
  });
  invalidateCache("analytics:");
  invalidateCache("command-center:");
  return created;
}

export async function deleteAdSpendLog(
  id: string,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const deleted = await withTransaction(async (tx) => {
    const [row] = await tx
      .delete(adSpendLogs)
      .where(eq(adSpendLogs.id, id))
      .returning();
    if (!row) throw new AppError("Ad spend entry not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "AD_SPEND_DELETED",
      entityType: "ad_spend_log",
      entityId: id,
      beforeJson: row as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return row;
  });
  invalidateCache("analytics:");
  invalidateCache("command-center:");
  return deleted;
}

// ---------- Funnel, Attribution & Net Profit Analytics ----------

const FUNNEL_STAGES = [
  "product_impression",
  "product_view",
  "wishlist_add",
  "cart_add",
  "checkout_start",
  "purchase",
] as const;

export type AnalyticsSection =
  | "profitability"
  | "funnel"
  | "attribution"
  | "productFunnel"
  | "dailyTrend"
  | "topPerformers"
  | "promos"
  | "wishlists"
  | "carts"
  | "zones"
  | "returns"
  | "customerLoyalty"
  | "traffic";

const ANALYTICS_CACHE_TTL_MS = 30_000;

export async function getAnalyticsOverview(
  daysOrRange:
    | number
    | {
        days?: number;
        startDate?: string;
        endDate?: string;
        sections?: AnalyticsSection[];
        forceFresh?: boolean;
      } = 30
) {
  const opts =
    typeof daysOrRange === "number" ? { days: daysOrRange } : daysOrRange;

  const sectionSet = opts.sections ? new Set<AnalyticsSection>(opts.sections) : null;
  const has = (s: AnalyticsSection) => !sectionSet || sectionSet.has(s);
  const sectionKey = sectionSet
    ? Array.from(sectionSet).sort().join(",")
    : "all";

  let since: Date;
  let until: Date;
  let sinceDateStr: string;
  let untilDateStr: string;
  let safeDays: number;

  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (
    opts.startDate &&
    opts.endDate &&
    isoDateRe.test(opts.startDate) &&
    isoDateRe.test(opts.endDate)
  ) {
    sinceDateStr = opts.startDate <= opts.endDate ? opts.startDate : opts.endDate;
    untilDateStr = opts.endDate >= opts.startDate ? opts.endDate : opts.startDate;
    since = new Date(`${sinceDateStr}T00:00:00.000Z`);
    until = new Date(`${untilDateStr}T23:59:59.999Z`);
    const maxWindowStart = new Date(until.getTime() - 364 * 24 * 60 * 60 * 1000);
    if (since < maxWindowStart) {
      since = new Date(maxWindowStart.toISOString().slice(0, 10) + "T00:00:00.000Z");
      sinceDateStr = since.toISOString().slice(0, 10);
    }
    safeDays = Math.max(
      1,
      Math.min(
        365,
        Math.round((until.getTime() - since.getTime()) / (24 * 60 * 60 * 1000)) + 1
      )
    );
  } else {
    safeDays = Math.min(Math.max(1, opts.days ?? 30), 365);
    until = new Date();
    since = new Date(until.getTime() - (safeDays - 1) * 24 * 60 * 60 * 1000);
    sinceDateStr = since.toISOString().slice(0, 10);
    untilDateStr = until.toISOString().slice(0, 10);
  }

  const cacheKey = `analytics:overview:${sinceDateStr}:${untilDateStr}:${sectionKey}`;

  return getOrSetCache(
    cacheKey,
    ANALYTICS_CACHE_TTL_MS,
    async () => {
      const emptyRows = { rows: [] as Record<string, unknown>[] };

  // Run only the independent analytical queries needed by the requested sections
  const [
    funnelResult,
    attributionResult,
    productFunnelResult,
    periodOrders,
    periodAdSpend,
    dailyTrendResult,
    productCountRows,
    topProductsResult,
    topCategoriesResult,
    couponStatsResult,
    activeCouponsRows,
    activeOffersRows,
    wishlistSummaryResult,
    topWishlistedResult,
    cartSummaryResult,
    topAbandonedCartResult,
    zonePerformanceResult,
    returnsSummaryResult,
    returnsReasonResult,
    customerLoyaltyResult,
    trafficAudienceResult,
    trafficSourcesResult,
    trafficDevicesResult,
    trafficLiveResult,
  ] = await Promise.all([
    // 1. Funnel counts split by logged-in vs guest
    has("funnel") || has("wishlists")
      ? db.execute(sql`
      SELECT
        event_type,
        COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_count,
        COUNT(*) FILTER (WHERE customer_id IS NULL)::int AS guest_count,
        COUNT(*)::int AS total_count
      FROM analytics_events
      WHERE created_at >= ${since} AND created_at <= ${until}
      GROUP BY event_type
    `)
      : Promise.resolve(emptyRows),
    // 2. Attributed Conversion Windows (7-day and 30-day after wishlist/cart/checkout -> purchase)
    has("attribution") || has("wishlists")
      ? db.execute(sql`
      WITH intents AS (
        SELECT
          COALESCE(customer_id::text, session_id) AS actor_key,
          event_type,
          MIN(created_at) AS first_intent_at
        FROM analytics_events
        WHERE event_type IN ('wishlist_add', 'cart_add', 'checkout_start')
          AND created_at >= ${since} AND created_at <= ${until}
        GROUP BY 1, 2
      ),
      purchases AS (
        SELECT
          COALESCE(customer_id::text, session_id) AS actor_key,
          created_at AS purchased_at
        FROM analytics_events
        WHERE event_type = 'purchase'
          AND created_at >= ${since} AND created_at <= ${until}
      )
      SELECT
        i.event_type,
        COUNT(DISTINCT i.actor_key)::int AS intent_actors,
        COUNT(DISTINCT CASE
          WHEN p.purchased_at >= i.first_intent_at
           AND p.purchased_at <= i.first_intent_at + INTERVAL '7 days'
          THEN i.actor_key END)::int AS converted_7d,
        COUNT(DISTINCT CASE
          WHEN p.purchased_at >= i.first_intent_at
           AND p.purchased_at <= i.first_intent_at + INTERVAL '30 days'
          THEN i.actor_key END)::int AS converted_30d
      FROM intents i
      LEFT JOIN purchases p ON p.actor_key = i.actor_key
      GROUP BY i.event_type
    `)
      : Promise.resolve(emptyRows),
    // 3. Product-level funnel breakdown (top 20 products)
    has("productFunnel")
      ? db.execute(sql`
      SELECT
        e.product_id,
        p.title AS product_title,
        COUNT(*) FILTER (WHERE e.event_type = 'product_impression')::int AS impressions,
        COUNT(*) FILTER (WHERE e.event_type = 'product_view')::int AS views,
        COUNT(*) FILTER (WHERE e.event_type = 'wishlist_add')::int AS wishlists,
        COUNT(*) FILTER (WHERE e.event_type = 'cart_add')::int AS cart_adds,
        COUNT(*) FILTER (WHERE e.event_type = 'purchase')::int AS purchases
      FROM analytics_events e
      INNER JOIN products p ON p.id = e.product_id
      WHERE e.created_at >= ${since} AND e.created_at <= ${until} AND e.product_id IS NOT NULL
      GROUP BY e.product_id, p.title
      ORDER BY views DESC, impressions DESC
      LIMIT 20
    `)
      : Promise.resolve(emptyRows),
    // 4a. Period orders
    has("profitability")
      ? db
          .select()
          .from(orders)
          .where(
            and(
              gte(orders.createdAt, since),
              sql`${orders.createdAt} <= ${until}`
            )
          )
      : Promise.resolve([]),
    // 4b. Period ad spend
    has("profitability")
      ? db
          .select()
          .from(adSpendLogs)
          .where(
            and(
              gte(adSpendLogs.spendDate, sinceDateStr),
              sql`${adSpendLogs.spendDate} <= ${untilDateStr}`
            )
          )
      : Promise.resolve([]),
    // 5. Daily time-series trend across the selected period (index-friendly range filter first)
    has("dailyTrend")
      ? db.execute(sql`
      WITH days AS (
        SELECT generate_series(
          ${sinceDateStr}::date,
          ${untilDateStr}::date,
          INTERVAL '1 day'
        )::date AS day
      ),
      daily_events AS (
        SELECT
          created_at::date AS day,
          COUNT(*) FILTER (WHERE event_type = 'product_impression')::int AS impressions,
          COUNT(*) FILTER (WHERE event_type = 'product_view')::int AS views,
          COUNT(*) FILTER (WHERE event_type = 'wishlist_add')::int AS wishlists,
          COUNT(*) FILTER (WHERE event_type = 'cart_add')::int AS cart_adds,
          COUNT(*) FILTER (WHERE event_type = 'checkout_start')::int AS checkout_starts,
          COUNT(*) FILTER (WHERE event_type = 'purchase')::int AS purchases,
          COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_events,
          COUNT(*) FILTER (WHERE customer_id IS NULL)::int AS guest_events
        FROM analytics_events
        WHERE created_at >= ${since} AND created_at <= ${until}
        GROUP BY 1
      )
      SELECT
        to_char(d.day, 'YYYY-MM-DD') AS date,
        COALESCE(de.impressions, 0)::int AS impressions,
        COALESCE(de.views, 0)::int AS views,
        COALESCE(de.wishlists, 0)::int AS wishlists,
        COALESCE(de.cart_adds, 0)::int AS cart_adds,
        COALESCE(de.checkout_starts, 0)::int AS checkout_starts,
        COALESCE(de.purchases, 0)::int AS purchases,
        COALESCE(de.logged_in_events, 0)::int AS logged_in_events,
        COALESCE(de.guest_events, 0)::int AS guest_events
      FROM days d
      LEFT JOIN daily_events de ON de.day = d.day
      ORDER BY d.day ASC
    `)
      : Promise.resolve(emptyRows),
    // 6. Active product count
    has("topPerformers") || has("productFunnel")
      ? db.select({ count: sql<number>`count(*)::int` }).from(products)
      : Promise.resolve([{ count: 0 }]),
    // 7. Top Products leaderboard (units sold, revenue, net profit, views)
    has("topPerformers")
      ? db.execute(sql`
      WITH sold AS (
        SELECT
          pv.product_id,
          SUM(oi.quantity)::int AS units_sold,
          COUNT(DISTINCT oi.order_id)::int AS order_count,
          SUM(oi.line_total::numeric)::numeric(12,2) AS revenue,
          SUM((oi.line_total::numeric) - (oi.cost_price_snapshot::numeric * oi.quantity))::numeric(12,2) AS gross_profit
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        INNER JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.created_at >= ${since} AND o.created_at <= ${until}
          AND o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
        GROUP BY pv.product_id
      ),
      viewed AS (
        SELECT
          product_id,
          COUNT(*) FILTER (WHERE event_type = 'product_view')::int AS views
        FROM analytics_events
        WHERE created_at >= ${since} AND created_at <= ${until} AND product_id IS NOT NULL
        GROUP BY product_id
      )
      SELECT
        p.id AS product_id,
        p.title AS product_title,
        COALESCE(s.units_sold, 0)::int AS units_sold,
        COALESCE(s.order_count, 0)::int AS order_count,
        COALESCE(s.revenue, 0)::numeric(12,2) AS revenue,
        COALESCE(s.gross_profit, 0)::numeric(12,2) AS profit,
        COALESCE(v.views, 0)::int AS views
      FROM products p
      LEFT JOIN sold s ON s.product_id = p.id
      LEFT JOIN viewed v ON v.product_id = p.id
      WHERE COALESCE(s.units_sold, 0) > 0 OR COALESCE(v.views, 0) > 0
      ORDER BY COALESCE(s.revenue, 0) DESC, COALESCE(v.views, 0) DESC
      LIMIT 15
    `)
      : Promise.resolve(emptyRows),
    // 8. Top Categories leaderboard (revenue, orders, units, views)
    has("topPerformers")
      ? db.execute(sql`
      WITH cat_sales AS (
        SELECT
          p.category_id,
          COUNT(DISTINCT oi.order_id)::int AS order_count,
          SUM(oi.quantity)::int AS units_sold,
          SUM(oi.line_total::numeric)::numeric(12,2) AS revenue
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        INNER JOIN product_variants pv ON pv.id = oi.variant_id
        INNER JOIN products p ON p.id = pv.product_id
        WHERE o.created_at >= ${since} AND o.created_at <= ${until}
          AND o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
        GROUP BY p.category_id
      ),
      cat_views AS (
        SELECT
          p.category_id,
          COUNT(*) FILTER (WHERE e.event_type = 'product_view')::int AS views
        FROM analytics_events e
        INNER JOIN products p ON p.id = e.product_id
        WHERE e.created_at >= ${since} AND e.created_at <= ${until}
        GROUP BY p.category_id
      )
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        COALESCE(s.order_count, 0)::int AS order_count,
        COALESCE(s.units_sold, 0)::int AS units_sold,
        COALESCE(s.revenue, 0)::numeric(12,2) AS revenue,
        COALESCE(v.views, 0)::int AS views
      FROM categories c
      LEFT JOIN cat_sales s ON s.category_id = c.id
      LEFT JOIN cat_views v ON v.category_id = c.id
      WHERE COALESCE(s.order_count, 0) > 0 OR COALESCE(v.views, 0) > 0
      ORDER BY COALESCE(s.revenue, 0) DESC, COALESCE(v.views, 0) DESC
      LIMIT 12
    `)
      : Promise.resolve(emptyRows),
    // 9. Coupon performance in period
    has("promos")
      ? db.execute(sql`
      SELECT
        coupon_code,
        COUNT(*)::int AS orders_count,
        SUM(subtotal_amount::numeric)::numeric(12,2) AS gross_revenue,
        SUM(discount_amount::numeric)::numeric(12,2) AS discount_given
      FROM orders
      WHERE created_at >= ${since} AND created_at <= ${until}
        AND coupon_code IS NOT NULL
        AND order_status != 'cancelled'
      GROUP BY coupon_code
      ORDER BY gross_revenue DESC
    `)
      : Promise.resolve(emptyRows),
    has("promos")
      ? db.select().from(coupons).orderBy(desc(coupons.usedCount)).limit(20)
      : Promise.resolve([]),
    has("promos")
      ? db.select().from(offers).orderBy(desc(offers.createdAt)).limit(20)
      : Promise.resolve([]),
    // 6. Active Wishlist aggregate summary
    has("wishlists")
      ? db.execute(sql`
      SELECT
        COUNT(*)::int AS total_items,
        COUNT(DISTINCT wi.wishlist_id)::int AS unique_wishlists,
        COALESCE(SUM(COALESCE(pv.price::numeric, p.base_price::numeric)), 0)::float8 AS potential_revenue
      FROM wishlist_items wi
      INNER JOIN products p ON p.id = wi.product_id
      LEFT JOIN product_variants pv ON pv.id = wi.variant_id
    `)
      : Promise.resolve(emptyRows),
    // 7. Top wishlisted products with live stock & period purchases
    has("wishlists")
      ? db.execute(sql`
      WITH stock_by_product AS (
        SELECT
          pv.product_id,
          COALESCE(SUM(il.available_qty), 0)::int AS available_qty
        FROM product_variants pv
        LEFT JOIN inventory_levels il ON il.variant_id = pv.id
        WHERE pv.is_active = true
        GROUP BY pv.product_id
      ),
      period_purchases AS (
        SELECT
          pv.product_id,
          COALESCE(SUM(oi.quantity), 0)::int AS purchased_units
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        INNER JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.created_at >= ${since} AND o.created_at <= ${until}
          AND o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
        GROUP BY pv.product_id
      )
      SELECT
        p.id AS product_id,
        p.title AS product_title,
        COUNT(wi.id)::int AS wishlist_count,
        COALESCE(MIN(pv.price::numeric), p.base_price::numeric)::float8 AS price,
        COALESCE(sbp.available_qty, 0)::int AS available_qty,
        COALESCE(pp.purchased_units, 0)::int AS period_purchases
      FROM wishlist_items wi
      INNER JOIN products p ON p.id = wi.product_id
      LEFT JOIN product_variants pv ON pv.id = wi.variant_id
      LEFT JOIN stock_by_product sbp ON sbp.product_id = p.id
      LEFT JOIN period_purchases pp ON pp.product_id = p.id
      GROUP BY p.id, p.title, p.base_price, sbp.available_qty, pp.purchased_units
      ORDER BY wishlist_count DESC
      LIMIT 8
    `)
      : Promise.resolve(emptyRows),
    // 8. Active vs abandoned carts summary (> 1h idle = abandoned)
    has("carts")
      ? db.execute(sql`
      WITH cart_totals AS (
        SELECT
          c.id,
          c.updated_at,
          COALESCE(SUM(ci.quantity), 0)::int AS item_qty,
          COALESCE(SUM(ci.quantity * pv.price::numeric), 0)::float8 AS cart_value
        FROM carts c
        INNER JOIN cart_items ci ON ci.cart_id = c.id
        INNER JOIN product_variants pv ON pv.id = ci.variant_id
        GROUP BY c.id, c.updated_at
      )
      SELECT
        COUNT(*) FILTER (WHERE updated_at >= NOW() - INTERVAL '1 hour')::int AS active_carts,
        COUNT(*) FILTER (WHERE updated_at < NOW() - INTERVAL '1 hour')::int AS abandoned_carts,
        COALESCE(SUM(item_qty), 0)::int AS total_cart_items,
        COALESCE(SUM(cart_value) FILTER (WHERE updated_at >= NOW() - INTERVAL '1 hour'), 0)::float8 AS active_value,
        COALESCE(SUM(cart_value) FILTER (WHERE updated_at < NOW() - INTERVAL '1 hour'), 0)::float8 AS abandoned_value
      FROM cart_totals
    `)
      : Promise.resolve(emptyRows),
    // 9. Top abandoned cart products
    has("carts")
      ? db.execute(sql`
      SELECT
        p.id AS product_id,
        p.title AS product_title,
        COALESCE(SUM(ci.quantity), 0)::int AS qty,
        COALESCE(SUM(ci.quantity * pv.price::numeric), 0)::float8 AS value
      FROM cart_items ci
      INNER JOIN carts c ON c.id = ci.cart_id
      INNER JOIN product_variants pv ON pv.id = ci.variant_id
      INNER JOIN products p ON p.id = pv.product_id
      WHERE c.updated_at < NOW() - INTERVAL '1 hour'
      GROUP BY p.id, p.title
      ORDER BY value DESC, qty DESC
      LIMIT 5
    `)
      : Promise.resolve(emptyRows),
    // 10. Shipping Zone / City performance & RTO breakdown
    has("zones")
      ? db.execute(sql`
      SELECT
        COALESCE(
          sz.name,
          NULLIF(TRIM(o.shipping_address_json->>'city'), ''),
          'Unassigned'
        ) AS zone_name,
        COUNT(*)::int AS orders,
        COALESCE(SUM(o.subtotal_amount::numeric) FILTER (
          WHERE o.order_status NOT IN ('cancelled', 'returned', 'pending_restock_inspection')
        ), 0)::float8 AS revenue,
        COUNT(*) FILTER (WHERE o.order_status = 'delivered')::int AS delivered_count,
        COUNT(*) FILTER (WHERE o.order_status IN ('returned', 'pending_restock_inspection'))::int AS rto_count,
        COUNT(*) FILTER (WHERE o.order_status IN ('delivered', 'returned', 'pending_restock_inspection'))::int AS terminal_count
      FROM orders o
      LEFT JOIN shipping_zones sz ON sz.id = o.shipping_zone_id
      WHERE o.created_at >= ${since} AND o.created_at <= ${until}
        AND o.order_status != 'cancelled'
      GROUP BY 1
      ORDER BY orders DESC, revenue DESC
      LIMIT 8
    `)
      : Promise.resolve(emptyRows),
    // 11. Returns & refunds summary in period
    has("returns")
      ? db.execute(sql`
      WITH req_agg AS (
        SELECT
          COUNT(*)::int AS total_requests,
          COUNT(*) FILTER (WHERE status = 'requested')::int AS pending_count,
          COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_count,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count,
          COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_count,
          COALESCE(SUM(refund_amount::numeric) FILTER (WHERE status = 'completed'), 0)::float8 AS total_refunded,
          COALESCE(SUM(refund_amount::numeric) FILTER (WHERE status = 'completed' AND refund_method = 'store_credit'), 0)::float8 AS store_credit_refunded,
          COALESCE(SUM(refund_amount::numeric) FILTER (WHERE status = 'completed' AND refund_method = 'manual_payout'), 0)::float8 AS manual_payout_refunded
        FROM return_requests
        WHERE created_at >= ${since} AND created_at <= ${until}
      ),
      item_agg AS (
        SELECT
          COALESCE(SUM(ri.quantity) FILTER (WHERE ri.restock_item = true), 0)::int AS restocked_units,
          COALESCE(SUM(ri.quantity) FILTER (WHERE ri.restock_item = false), 0)::int AS damaged_units
        FROM return_items ri
        INNER JOIN return_requests rr ON rr.id = ri.return_request_id
        WHERE rr.created_at >= ${since} AND rr.created_at <= ${until}
      )
      SELECT * FROM req_agg CROSS JOIN item_agg
    `)
      : Promise.resolve(emptyRows),
    // 12. Top return reasons in period
    has("returns")
      ? db.execute(sql`
      SELECT
        COALESCE(NULLIF(TRIM(reason), ''), 'Unspecified') AS reason,
        COUNT(*)::int AS count
      FROM return_requests
      WHERE created_at >= ${since} AND created_at <= ${until}
      GROUP BY 1
      ORDER BY count DESC
      LIMIT 5
    `)
      : Promise.resolve(emptyRows),
    // 13. Customer & loyalty wallet snapshot
    has("customerLoyalty")
      ? db.execute(sql`
      WITH cust_agg AS (
        SELECT
          COUNT(*)::int AS total_customers,
          COUNT(*) FILTER (WHERE created_at >= ${since} AND created_at <= ${until})::int AS new_customers,
          COUNT(*) FILTER (WHERE risk_flag = 'watch')::int AS watch_flag_count,
          COUNT(*) FILTER (WHERE risk_flag = 'blocked')::int AS blocked_flag_count
        FROM customers
      ),
      wallet_agg AS (
        SELECT
          COALESCE(SUM(credit_balance::numeric), 0)::float8 AS total_store_credit,
          COALESCE(SUM(coin_balance), 0)::int AS total_reward_coins,
          COUNT(*) FILTER (WHERE credit_balance::numeric > 0 OR coin_balance > 0)::int AS wallets_with_balance
        FROM customer_wallets
      ),
      repeat_agg AS (
        SELECT
          COUNT(DISTINCT o.customer_phone)::int AS returning_buyers
        FROM orders o
        WHERE o.created_at >= ${since} AND o.created_at <= ${until}
          AND o.order_status != 'cancelled'
          AND EXISTS (
            SELECT 1 FROM orders prev
            WHERE prev.customer_phone = o.customer_phone
              AND prev.order_status != 'cancelled'
              AND prev.created_at < o.created_at
          )
      )
      SELECT * FROM cust_agg CROSS JOIN wallet_agg CROSS JOIN repeat_agg
    `)
      : Promise.resolve(emptyRows),
    // 14. Traffic audience (unique visitors, logged-in vs guest sessions)
    has("traffic")
      ? db.execute(sql`
          SELECT
            COUNT(DISTINCT COALESCE(customer_id::text, session_id))::int AS unique_visitors,
            COUNT(DISTINCT customer_id) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_visitors,
            COUNT(DISTINCT session_id) FILTER (WHERE customer_id IS NULL)::int AS guest_visitors,
            COUNT(*)::int AS total_events
          FROM analytics_events
          WHERE created_at >= ${since} AND created_at <= ${until}
        `)
      : Promise.resolve(emptyRows),
    // 15. Traffic sources (where visitors came from via utm_source)
    has("traffic")
      ? db.execute(sql`
          SELECT
            COALESCE(NULLIF(LOWER(TRIM(utm_source)), ''), 'direct') AS source,
            COUNT(DISTINCT COALESCE(customer_id::text, session_id))::int AS visitors,
            COUNT(*)::int AS events
          FROM analytics_events
          WHERE created_at >= ${since} AND created_at <= ${until}
          GROUP BY 1
          ORDER BY visitors DESC, events DESC
          LIMIT 6
        `)
      : Promise.resolve(emptyRows),
    // 16. Device breakdown (combining page_performance_logs in period + site_presence)
    has("traffic")
      ? db.execute(sql`
          WITH combined_devices AS (
            SELECT LOWER(COALESCE(NULLIF(TRIM(device_type), ''), 'desktop')) AS device_type
            FROM page_performance_logs
            WHERE created_at >= ${since} AND created_at <= ${until}
            UNION ALL
            SELECT LOWER(COALESCE(NULLIF(TRIM(device_type), ''), 'desktop')) AS device_type
            FROM site_presence
            WHERE last_seen_at >= ${since} AND last_seen_at <= ${until}
          )
          SELECT
            device_type,
            COUNT(*)::int AS visits
          FROM combined_devices
          GROUP BY 1
          ORDER BY visits DESC
        `)
      : Promise.resolve(emptyRows),
    // 17. Live online visitors, active paths & recent user agents for browser/OS breakdown
    has("traffic")
      ? db.execute(sql`
          SELECT
            session_id,
            surface,
            current_path,
            device_type,
            user_agent,
            (last_seen_at >= NOW() - INTERVAL '90 seconds') AS is_live
          FROM site_presence
          WHERE last_seen_at >= ${since} AND last_seen_at <= ${until}
          ORDER BY last_seen_at DESC
          LIMIT 250
        `)
      : Promise.resolve(emptyRows),
  ]);

  const funnelMap = new Map<
    string,
    { loggedIn: number; guest: number; total: number }
  >();
  for (const row of funnelResult.rows as Array<{
    event_type: string;
    logged_in_count: number;
    guest_count: number;
    total_count: number;
  }>) {
    funnelMap.set(row.event_type, {
      loggedIn: Number(row.logged_in_count),
      guest: Number(row.guest_count),
      total: Number(row.total_count),
    });
  }

  // 2. Attributed Conversion Windows & 3. Product-level funnel already fetched in Promise.all above
  const funnel = FUNNEL_STAGES.map((stage, idx) => {
    const counts = funnelMap.get(stage) ?? { loggedIn: 0, guest: 0, total: 0 };
    const prevStage = idx > 0 ? FUNNEL_STAGES[idx - 1] : null;
    const prevTotal = prevStage ? (funnelMap.get(prevStage)?.total ?? 0) : 0;
    const stepConversionPct =
      idx === 0
        ? 100
        : prevTotal > 0
          ? Number(((counts.total / prevTotal) * 100).toFixed(2))
          : 0;
    const dropOffPct =
      idx === 0 ? 0 : Number(Math.max(0, 100 - stepConversionPct).toFixed(2));

    return {
      stage,
      loggedInCount: counts.loggedIn,
      guestCount: counts.guest,
      totalCount: counts.total,
      stepConversionPct,
      dropOffPct,
    };
  });

  const attributedWindows = (
    attributionResult.rows as Array<{
      event_type: string;
      intent_actors: number;
      converted_7d: number;
      converted_30d: number;
    }>
  ).map((r) => ({
    intentStage: r.event_type,
    intentActors: Number(r.intent_actors),
    converted7d: Number(r.converted_7d),
    converted30d: Number(r.converted_30d),
    rate7dPct:
      Number(r.intent_actors) > 0
        ? Number(((Number(r.converted_7d) / Number(r.intent_actors)) * 100).toFixed(2))
        : 0,
    rate30dPct:
      Number(r.intent_actors) > 0
        ? Number(((Number(r.converted_30d) / Number(r.intent_actors)) * 100).toFixed(2))
        : 0,
  }));

  // Product-level funnel breakdown already fetched in Promise.all above

  const productFunnel = (
    productFunnelResult.rows as Array<{
      product_id: string;
      product_title: string;
      impressions: number;
      views: number;
      wishlists: number;
      cart_adds: number;
      purchases: number;
    }>
  ).map((r) => ({
    productId: r.product_id,
    productTitle: r.product_title,
    impressions: Number(r.impressions),
    views: Number(r.views),
    wishlists: Number(r.wishlists),
    cartAdds: Number(r.cart_adds),
    purchases: Number(r.purchases),
    viewToPurchasePct:
      Number(r.views) > 0
        ? Number(((Number(r.purchases) / Number(r.views)) * 100).toFixed(2))
        : 0,
  }));

  // 4. Profitability Math (Revenue - COGS - Delivery Loss - Ad Spend)
  const validOrders = periodOrders.filter((o) => o.orderStatus !== "cancelled");
  const validOrderIds = validOrders.map((o) => o.id);

  // Exclude returned orders from COGS
  const returnedOrderIds = new Set(
    validOrders
      .filter(
        (o) =>
          o.orderStatus === "returned" ||
          o.orderStatus === "pending_restock_inspection"
      )
      .map((o) => o.id)
  );
  const nonReturnedOrderIds = validOrders
    .filter((o) => !returnedOrderIds.has(o.id))
    .map((o) => o.id);

  const [periodOrderItems, completedRefunds] = await Promise.all([
    validOrderIds.length > 0
      ? db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.orderId, validOrderIds))
      : Promise.resolve([]),
    nonReturnedOrderIds.length > 0
      ? db
          .select({
            orderId: returnRequests.orderId,
            refundAmount: returnRequests.refundAmount,
          })
          .from(returnRequests)
          .where(
            and(
              inArray(returnRequests.orderId, nonReturnedOrderIds),
              eq(returnRequests.status, "completed")
            )
          )
      : Promise.resolve([]),
  ]);

  let grossRevenue = 0;
  let discounts = 0;
  let coinRedemptionValue = 0;
  let totalCoinsRedeemed = 0;
  let deliveryLoss = 0;
  let rtoCount = 0;

  const utmRevenueMap = new Map<string, { orders: number; revenue: number }>();

  for (const o of validOrders) {
    const isReturned =
      o.orderStatus === "returned" ||
      o.orderStatus === "pending_restock_inspection";
    const subtotal = Number.parseFloat(o.subtotalAmount);
    const shippingFee = Number.parseFloat(o.shippingFee);
    const discount = Number.parseFloat(o.discountAmount);
    const coinDisc = Number.parseFloat(o.coinDiscountAmount);
    const actualDelCost = o.actualDeliveryCost
      ? Number.parseFloat(o.actualDeliveryCost)
      : shippingFee;

    if (isReturned) {
      rtoCount++;
      // Full delivery cost lost on RTO / returned orders
      deliveryLoss += actualDelCost;
    } else {
      // Industry-standard Gross Product Sales (excludes pass-through courier shipping fee)
      grossRevenue += subtotal;
      discounts += discount;
      coinRedemptionValue += coinDisc;
      totalCoinsRedeemed += o.coinsRedeemed;
      // Net shipping subsidy when actual courier invoice > customer shipping_fee
      if (actualDelCost > shippingFee) {
        deliveryLoss += actualDelCost - shippingFee;
      }

      const channel = o.utmSource || "direct";
      const prev = utmRevenueMap.get(channel) ?? { orders: 0, revenue: 0 };
      prev.orders += 1;
      prev.revenue += subtotal - discount - coinDisc;
      utmRevenueMap.set(channel, prev);
    }
  }

  let cogs = 0;
  for (const item of periodOrderItems) {
    if (returnedOrderIds.has(item.orderId)) continue;
    cogs += Number.parseFloat(item.costPriceSnapshot) * item.quantity;
  }

  let partialRefunds = 0;
  for (const r of completedRefunds) {
    if (r.refundAmount) {
      partialRefunds += Number.parseFloat(r.refundAmount);
    }
  }

  let adSpend = 0;
  const adSpendByChannel = new Map<string, number>();
  for (const log of periodAdSpend) {
    const amt = Number.parseFloat(log.amount);
    adSpend += amt;
    adSpendByChannel.set(
      log.channel,
      (adSpendByChannel.get(log.channel) ?? 0) + amt
    );
  }

  const netRevenue =
    grossRevenue - discounts - coinRedemptionValue - partialRefunds;
  const netProfit = netRevenue - cogs - deliveryLoss - adSpend;
  const netMarginPct =
    grossRevenue > 0 ? Number(((netProfit / grossRevenue) * 100).toFixed(2)) : 0;

  const allChannels = new Set([
    ...utmRevenueMap.keys(),
    ...adSpendByChannel.keys(),
  ]);
  const channelAttribution = Array.from(allChannels).map((channel) => {
    const rev = utmRevenueMap.get(channel)?.revenue ?? 0;
    const ordCount = utmRevenueMap.get(channel)?.orders ?? 0;
    const spend = adSpendByChannel.get(channel) ?? 0;
    return {
      channel,
      orders: ordCount,
      revenue: toNumericString(rev),
      adSpend: toNumericString(spend),
      roas: spend > 0 ? Number((rev / spend).toFixed(2)) : null,
    };
  });

  const dailyTrend = (
    dailyTrendResult.rows as Array<{
      date: string;
      impressions: number;
      views: number;
      wishlists: number;
      cart_adds: number;
      checkout_starts: number;
      purchases: number;
      logged_in_events: number;
      guest_events: number;
    }>
  ).map((r) => ({
    date: r.date,
    impressions: Number(r.impressions),
    views: Number(r.views),
    wishlists: Number(r.wishlists),
    cartAdds: Number(r.cart_adds),
    checkoutStarts: Number(r.checkout_starts),
    purchases: Number(r.purchases),
    loggedInEvents: Number(r.logged_in_events),
    guestEvents: Number(r.guest_events),
  }));

  const topProducts = (
    topProductsResult.rows as Array<{
      product_id: string;
      product_title: string;
      units_sold: number;
      order_count: number;
      revenue: string;
      profit: string;
      views: number;
    }>
  ).map((r) => ({
    productId: r.product_id,
    productTitle: r.product_title,
    unitsSold: Number(r.units_sold),
    orderCount: Number(r.order_count),
    revenue: Number(r.revenue),
    profit: Number(r.profit),
    views: Number(r.views),
  }));

  const topCategories = (
    topCategoriesResult.rows as Array<{
      category_id: string;
      category_name: string;
      order_count: number;
      units_sold: number;
      revenue: string;
      views: number;
    }>
  ).map((r) => ({
    categoryId: r.category_id,
    categoryName: r.category_name,
    orderCount: Number(r.order_count),
    unitsSold: Number(r.units_sold),
    revenue: Number(r.revenue),
    views: Number(r.views),
  }));

  const couponPeriodMap = new Map(
    (
      couponStatsResult.rows as Array<{
        coupon_code: string;
        orders_count: number;
        gross_revenue: string;
        discount_given: string;
      }>
    ).map((r) => [
      r.coupon_code,
      {
        orders: Number(r.orders_count),
        revenue: Number(r.gross_revenue),
        discountGiven: Number(r.discount_given),
      },
    ])
  );

  const couponPerformance = activeCouponsRows.map((c) => {
    const period = couponPeriodMap.get(c.code) ?? {
      orders: 0,
      revenue: 0,
      discountGiven: 0,
    };
    return {
      code: c.code,
      discountLabel:
        c.discountType === "percentage"
          ? `${c.discountValue}%`
          : `৳${c.discountValue}`,
      isActive: c.isActive,
      lifetimeUsed: c.usedCount,
      usageLimit: c.usageLimit,
      periodOrders: period.orders,
      periodRevenue: period.revenue,
      periodDiscount: period.discountGiven,
    };
  });

  const offerSummary = activeOffersRows.map((o) => ({
    id: o.id,
    title: o.title,
    offerType: o.offerType,
    discountLabel:
      o.discountType === "percentage"
        ? `${o.discountValue}% OFF`
        : `৳${o.discountValue} OFF`,
    isActive: o.isActive,
  }));

  // Compute Order Breakdown, Payment Mix, Hourly Distribution & Daily Financials from period data
  const todayStr = new Date().toISOString().slice(0, 10);
  const statusCounts = {
    pending: 0,
    confirmed: 0,
    packed: 0,
    shipped: 0,
    delivered: 0,
    rto: 0,
    cancelled: 0,
    exchanged: 0,
  };
  let todayOrders = 0;

  const paymentAcc = new Map<
    "cod" | "online" | "hybrid",
    { orders: number; revenue: number; rtoCount: number; terminalCount: number }
  >([
    ["cod", { orders: 0, revenue: 0, rtoCount: 0, terminalCount: 0 }],
    ["online", { orders: 0, revenue: 0, rtoCount: 0, terminalCount: 0 }],
    ["hybrid", { orders: 0, revenue: 0, rtoCount: 0, terminalCount: 0 }],
  ]);

  const hourlyCounts = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    orders: 0,
  }));

  const dailyFinancialMap = new Map<
    string,
    {
      date: string;
      orders: number;
      revenue: number;
      discounts: number;
      partialRefunds: number;
      cogs: number;
      adSpend: number;
      deliveryLoss: number;
    }
  >();

  // Pre-seed every date in [sinceDateStr..untilDateStr]
  {
    const cursor = new Date(`${sinceDateStr}T00:00:00.000Z`);
    const endDay = new Date(`${untilDateStr}T00:00:00.000Z`);
    while (cursor <= endDay) {
      const ds = cursor.toISOString().slice(0, 10);
      dailyFinancialMap.set(ds, {
        date: ds,
        orders: 0,
        revenue: 0,
        discounts: 0,
        partialRefunds: 0,
        cogs: 0,
        adSpend: 0,
        deliveryLoss: 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  const orderDateById = new Map<string, string>();
  for (const o of periodOrders) {
    const ds = o.createdAt.toISOString().slice(0, 10);
    orderDateById.set(o.id, ds);
    if (ds === todayStr && o.orderStatus !== "cancelled") {
      todayOrders++;
    }

    switch (o.orderStatus) {
      case "pending":
      case "pending_delivery_fee":
        statusCounts.pending++;
        break;
      case "confirmed":
        statusCounts.confirmed++;
        break;
      case "packed":
        statusCounts.packed++;
        break;
      case "shipped":
        statusCounts.shipped++;
        break;
      case "delivered":
        statusCounts.delivered++;
        break;
      case "returned":
      case "pending_restock_inspection":
        statusCounts.rto++;
        break;
      case "exchanged":
        statusCounts.exchanged++;
        break;
      case "cancelled":
        statusCounts.cancelled++;
        break;
    }

    if (o.orderStatus === "cancelled") continue;

    const hr = o.createdAt.getUTCHours();
    if (hourlyCounts[hr]) hourlyCounts[hr]!.orders++;

    const isReturned =
      o.orderStatus === "returned" ||
      o.orderStatus === "pending_restock_inspection";
    const subtotal = Number.parseFloat(o.subtotalAmount);
    const shippingFee = Number.parseFloat(o.shippingFee);
    const discount = Number.parseFloat(o.discountAmount);
    const coinDisc = Number.parseFloat(o.coinDiscountAmount);
    const actualDelCost = o.actualDeliveryCost
      ? Number.parseFloat(o.actualDeliveryCost)
      : shippingFee;

    const pm = paymentAcc.get(o.paymentMethod) ?? paymentAcc.get("cod")!;
    pm.orders += 1;
    if (isReturned) {
      pm.rtoCount += 1;
      pm.terminalCount += 1;
    } else {
      pm.revenue += subtotal;
      if (o.orderStatus === "delivered") pm.terminalCount += 1;
    }

    const dayBucket = dailyFinancialMap.get(ds);
    if (dayBucket) {
      if (isReturned) {
        dayBucket.deliveryLoss += actualDelCost;
      } else {
        dayBucket.orders += 1;
        dayBucket.revenue += subtotal;
        dayBucket.discounts += discount + coinDisc;
        if (actualDelCost > shippingFee) {
          dayBucket.deliveryLoss += actualDelCost - shippingFee;
        }
      }
    }
  }

  for (const item of periodOrderItems) {
    if (returnedOrderIds.has(item.orderId)) continue;
    const ds = orderDateById.get(item.orderId);
    const dayBucket = ds ? dailyFinancialMap.get(ds) : undefined;
    if (dayBucket) {
      dayBucket.cogs += Number.parseFloat(item.costPriceSnapshot) * item.quantity;
    }
  }

  for (const log of periodAdSpend) {
    const dayBucket = dailyFinancialMap.get(String(log.spendDate).slice(0, 10));
    if (dayBucket) {
      dayBucket.adSpend += Number.parseFloat(log.amount);
    }
  }

  for (const r of completedRefunds) {
    if (!r.refundAmount) continue;
    const ds = orderDateById.get(r.orderId);
    const dayBucket = ds ? dailyFinancialMap.get(ds) : undefined;
    if (dayBucket) {
      dayBucket.partialRefunds += Number.parseFloat(r.refundAmount);
    }
  }

  const dailyFinancials = Array.from(dailyFinancialMap.values()).map((d) => {
    const totalCost =
      d.cogs + d.adSpend + d.deliveryLoss + d.discounts + d.partialRefunds;
    const netProfitDay = d.revenue - totalCost;
    const aovDay = d.orders > 0 ? d.revenue / d.orders : 0;
    return {
      date: d.date,
      orders: d.orders,
      revenue: Number(d.revenue.toFixed(2)),
      aov: Number(aovDay.toFixed(2)),
      cogs: Number(d.cogs.toFixed(2)),
      adSpend: Number(d.adSpend.toFixed(2)),
      deliveryLoss: Number(d.deliveryLoss.toFixed(2)),
      totalCost: Number(totalCost.toFixed(2)),
      netProfit: Number(netProfitDay.toFixed(2)),
    };
  });

  const nonReturnedOrderCount = validOrders.length - rtoCount;
  const aov =
    nonReturnedOrderCount > 0
      ? Number((grossRevenue / nonReturnedOrderCount).toFixed(2))
      : 0;

  const paymentMix = (["cod", "online", "hybrid"] as const).map((method) => {
    const acc = paymentAcc.get(method)!;
    return {
      method,
      orders: acc.orders,
      revenue: Number(acc.revenue.toFixed(2)),
      rtoCount: acc.rtoCount,
      rtoRatePct:
        acc.terminalCount > 0
          ? Number(((acc.rtoCount / acc.terminalCount) * 100).toFixed(1))
          : 0,
    };
  });

  const orderBreakdown = {
    totalOrders: periodOrders.length,
    activeOrders: validOrders.length,
    todayOrders,
    aov,
    statusCounts,
    paymentMix,
    hourlyDistribution: hourlyCounts,
    dailyFinancials,
  };

  // Wishlist summary
  const wlRow = (wishlistSummaryResult.rows[0] ?? {}) as {
    total_items?: number;
    unique_wishlists?: number;
    potential_revenue?: number;
  };
  const wishlistAttr = attributedWindows.find(
    (a) => a.intentStage === "wishlist_add"
  );
  const wishlistStage = funnel.find((f) => f.stage === "wishlist_add");
  const wishlistSummary = {
    totalItems: Number(wlRow.total_items ?? 0),
    uniqueWishlists: Number(wlRow.unique_wishlists ?? 0),
    potentialRevenue: Number(Number(wlRow.potential_revenue ?? 0).toFixed(2)),
    periodAdds: wishlistStage?.totalCount ?? 0,
    conversionRate7dPct: wishlistAttr?.rate7dPct ?? 0,
    conversionRate30dPct: wishlistAttr?.rate30dPct ?? 0,
    topProducts: (
      topWishlistedResult.rows as Array<{
        product_id: string;
        product_title: string;
        wishlist_count: number;
        price: number;
        available_qty: number;
        period_purchases: number;
      }>
    ).map((r) => ({
      productId: r.product_id,
      productTitle: r.product_title,
      wishlistCount: Number(r.wishlist_count),
      price: Number(r.price),
      availableQty: Number(r.available_qty),
      periodPurchases: Number(r.period_purchases),
    })),
  };

  // Cart summary
  const cartRow = (cartSummaryResult.rows[0] ?? {}) as {
    active_carts?: number;
    abandoned_carts?: number;
    total_cart_items?: number;
    active_value?: number;
    abandoned_value?: number;
  };
  const cartSummary = {
    activeCarts: Number(cartRow.active_carts ?? 0),
    abandonedCarts: Number(cartRow.abandoned_carts ?? 0),
    totalCartItems: Number(cartRow.total_cart_items ?? 0),
    activeValue: Number(Number(cartRow.active_value ?? 0).toFixed(2)),
    abandonedValue: Number(Number(cartRow.abandoned_value ?? 0).toFixed(2)),
    topAbandonedProducts: (
      topAbandonedCartResult.rows as Array<{
        product_id: string;
        product_title: string;
        qty: number;
        value: number;
      }>
    ).map((r) => ({
      productId: r.product_id,
      productTitle: r.product_title,
      qty: Number(r.qty),
      value: Number(Number(r.value).toFixed(2)),
    })),
  };

  // Shipping zone / city performance
  const zonePerformance = (
    zonePerformanceResult.rows as Array<{
      zone_name: string;
      orders: number;
      revenue: number;
      delivered_count: number;
      rto_count: number;
      terminal_count: number;
    }>
  ).map((r) => {
    const terminal = Number(r.terminal_count ?? 0);
    const delivered = Number(r.delivered_count ?? 0);
    const rto = Number(r.rto_count ?? 0);
    return {
      zoneName: r.zone_name,
      orders: Number(r.orders),
      revenue: Number(Number(r.revenue ?? 0).toFixed(2)),
      deliveredCount: delivered,
      rtoCount: rto,
      deliveryRatePct:
        terminal > 0 ? Number(((delivered / terminal) * 100).toFixed(1)) : 100,
      rtoRatePct:
        terminal > 0 ? Number(((rto / terminal) * 100).toFixed(1)) : 0,
    };
  });

  // Returns & refunds summary
  const retRow = (returnsSummaryResult.rows[0] ?? {}) as {
    total_requests?: number;
    pending_count?: number;
    approved_count?: number;
    completed_count?: number;
    rejected_count?: number;
    total_refunded?: number;
    store_credit_refunded?: number;
    manual_payout_refunded?: number;
    restocked_units?: number;
    damaged_units?: number;
  };
  const returnsSummary = {
    totalRequests: Number(retRow.total_requests ?? 0),
    pendingCount: Number(retRow.pending_count ?? 0),
    approvedCount: Number(retRow.approved_count ?? 0),
    completedCount: Number(retRow.completed_count ?? 0),
    rejectedCount: Number(retRow.rejected_count ?? 0),
    totalRefunded: Number(Number(retRow.total_refunded ?? 0).toFixed(2)),
    storeCreditRefunded: Number(
      Number(retRow.store_credit_refunded ?? 0).toFixed(2)
    ),
    manualPayoutRefunded: Number(
      Number(retRow.manual_payout_refunded ?? 0).toFixed(2)
    ),
    restockedUnits: Number(retRow.restocked_units ?? 0),
    damagedUnits: Number(retRow.damaged_units ?? 0),
    topReasons: (
      returnsReasonResult.rows as Array<{ reason: string; count: number }>
    ).map((r) => ({
      reason: r.reason,
      count: Number(r.count),
    })),
  };

  // Customer & loyalty wallet snapshot
  const custRow = (customerLoyaltyResult.rows[0] ?? {}) as {
    total_customers?: number;
    new_customers?: number;
    watch_flag_count?: number;
    blocked_flag_count?: number;
    total_store_credit?: number;
    total_reward_coins?: number;
    wallets_with_balance?: number;
    returning_buyers?: number;
  };
  const customerLoyalty = {
    totalCustomers: Number(custRow.total_customers ?? 0),
    newCustomersInPeriod: Number(custRow.new_customers ?? 0),
    returningBuyersInPeriod: Number(custRow.returning_buyers ?? 0),
    watchFlagCount: Number(custRow.watch_flag_count ?? 0),
    blockedFlagCount: Number(custRow.blocked_flag_count ?? 0),
    totalStoreCreditLiability: Number(
      Number(custRow.total_store_credit ?? 0).toFixed(2)
    ),
    totalRewardCoinsLiability: Number(custRow.total_reward_coins ?? 0),
    walletsWithBalance: Number(custRow.wallets_with_balance ?? 0),
  };

  // Traffic & Visitors summary (Who, From Where, Which Device)
  const audRow = (trafficAudienceResult.rows[0] ?? {}) as {
    unique_visitors?: number;
    logged_in_visitors?: number;
    guest_visitors?: number;
    total_events?: number;
  };
  const trafficSources = (
    trafficSourcesResult.rows as Array<{
      source: string;
      visitors: number;
      events: number;
    }>
  ).map((r) => ({
    source: r.source,
    visitors: Number(r.visitors ?? 0),
    events: Number(r.events ?? 0),
  }));

  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };
  for (const r of trafficDevicesResult.rows as Array<{
    device_type: string;
    visits: number;
  }>) {
    const dt = String(r.device_type || "desktop").toLowerCase();
    const v = Number(r.visits ?? 0);
    if (dt === "mobile") deviceCounts.mobile += v;
    else if (dt === "tablet") deviceCounts.tablet += v;
    else deviceCounts.desktop += v;
  }

  let liveTotal = 0;
  let liveStorefront = 0;
  let liveAdmin = 0;
  const browserMap = new Map<string, number>();
  const osMap = new Map<string, number>();
  const activePathMap = new Map<
    string,
    { path: string; surface: string; visitors: number }
  >();

  for (const r of trafficLiveResult.rows as Array<{
    surface: string;
    current_path?: string | null;
    user_agent: string | null;
    is_live: boolean;
  }>) {
    if (r.is_live) {
      liveTotal++;
      if (r.surface === "admin") liveAdmin++;
      else liveStorefront++;
      const p = r.current_path || "/";
      const pk = `${r.surface}:${p}`;
      const existing = activePathMap.get(pk);
      if (existing) existing.visitors++;
      else activePathMap.set(pk, { path: p, surface: r.surface, visitors: 1 });
    }
    const ua = r.user_agent ?? "";
    let browser = "Other";
    if (ua.includes("Edg/")) browser = "Edge";
    else if (ua.includes("Chrome/")) browser = "Chrome";
    else if (ua.includes("Firefox/")) browser = "Firefox";
    else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";

    let os = "Other";
    if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
    else if (ua.includes("Android")) os = "Android";
    else if (ua.includes("Mac OS X")) os = "macOS";
    else if (ua.includes("Windows")) os = "Windows";
    else if (ua.includes("Linux")) os = "Linux";

    if (ua) {
      browserMap.set(browser, (browserMap.get(browser) ?? 0) + 1);
      osMap.set(os, (osMap.get(os) ?? 0) + 1);
    }
  }

  const trafficSummary = {
    uniqueVisitors: Number(audRow.unique_visitors ?? 0),
    loggedInVisitors: Number(audRow.logged_in_visitors ?? 0),
    guestVisitors: Number(audRow.guest_visitors ?? 0),
    totalEvents: Number(audRow.total_events ?? 0),
    liveNow: {
      total: liveTotal,
      storefront: liveStorefront,
      admin: liveAdmin,
    },
    sources: trafficSources,
    devices: deviceCounts,
    topBrowsers: Array.from(browserMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    topOs: Array.from(osMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    activePages: Array.from(activePathMap.values())
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, 5),
  };

  return {
    periodDays: safeDays,
    profitability: {
      orderCount: nonReturnedOrderCount,
      rtoCount,
      grossRevenue: toNumericString(grossRevenue),
      discounts: toNumericString(discounts),
      coinRedemptionValue: toNumericString(coinRedemptionValue),
      totalCoinsRedeemed,
      partialRefunds: toNumericString(partialRefunds),
      netRevenue: toNumericString(netRevenue),
      cogs: toNumericString(cogs),
      deliveryLoss: toNumericString(deliveryLoss),
      adSpend: toNumericString(adSpend),
      netProfit: toNumericString(netProfit),
      netMarginPct,
    },
    funnel,
    attributedWindows,
    dailyTrend,
    productFunnel,
    topProducts,
    topCategories,
    couponPerformance,
    offerSummary,
    channelAttribution,
    orderBreakdown,
    wishlistSummary,
    cartSummary,
    zonePerformance,
    returnsSummary,
    customerLoyalty,
    trafficSummary,
    totalProducts: productCountRows[0]?.count ?? 0,
  };
    },
    { forceFresh: opts.forceFresh }
  );
}
