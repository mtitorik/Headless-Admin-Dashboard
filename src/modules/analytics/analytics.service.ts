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
  return withTransaction(async (tx) => {
    const [created] = await tx.insert(adSpendLogs).values(input).returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "AD_SPEND_LOGGED",
      entityType: "ad_spend_log",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function deleteAdSpendLog(
  id: string,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(adSpendLogs)
      .where(eq(adSpendLogs.id, id))
      .returning();
    if (!deleted) throw new AppError("Ad spend entry not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "AD_SPEND_DELETED",
      entityType: "ad_spend_log",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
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

export async function getAnalyticsOverview(
  daysOrRange: number | { days?: number; startDate?: string; endDate?: string } = 30
) {
  const opts =
    typeof daysOrRange === "number" ? { days: daysOrRange } : daysOrRange;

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

  // Run independent analytical queries in parallel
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
  ] = await Promise.all([
    // 1. Funnel counts split by logged-in vs guest
    db.execute(sql`
      SELECT
        event_type,
        COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_count,
        COUNT(*) FILTER (WHERE customer_id IS NULL)::int AS guest_count,
        COUNT(*)::int AS total_count
      FROM analytics_events
      WHERE created_at >= ${since} AND created_at <= ${until}
      GROUP BY event_type
    `),
    // 2. Attributed Conversion Windows (7-day and 30-day after wishlist/cart/checkout -> purchase)
    db.execute(sql`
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
    `),
    // 3. Product-level funnel breakdown (top 20 products)
    db.execute(sql`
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
    `),
    // 4a. Period orders
    db
      .select()
      .from(orders)
      .where(
        and(
          gte(orders.createdAt, since),
          sql`${orders.createdAt} <= ${until}`
        )
      ),
    // 4b. Period ad spend
    db
      .select()
      .from(adSpendLogs)
      .where(
        and(
          gte(adSpendLogs.spendDate, sinceDateStr),
          sql`${adSpendLogs.spendDate} <= ${untilDateStr}`
        )
      ),
    // 5. Daily time-series trend across the selected period (index-friendly range filter first)
    db.execute(sql`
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
    `),
    // 6. Active product count
    db.select({ count: sql<number>`count(*)::int` }).from(products),
    // 7. Top Products leaderboard (units sold, revenue, net profit, views)
    db.execute(sql`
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
    `),
    // 8. Top Categories leaderboard (revenue, orders, units, views)
    db.execute(sql`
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
    `),
    // 9. Coupon performance in period
    db.execute(sql`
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
    `),
    db.select().from(coupons).orderBy(desc(coupons.usedCount)).limit(20),
    db.select().from(offers).orderBy(desc(offers.createdAt)).limit(20),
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
          .select({ refundAmount: returnRequests.refundAmount })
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

  return {
    periodDays: safeDays,
    profitability: {
      orderCount: validOrders.length - rtoCount,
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
    totalProducts: productCountRows[0]?.count ?? 0,
  };
}
