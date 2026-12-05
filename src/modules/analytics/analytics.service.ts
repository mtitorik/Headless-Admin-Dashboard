import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  adSpendLogs,
  analyticsEvents,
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
  const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return db
    .select()
    .from(adSpendLogs)
    .where(gte(adSpendLogs.spendDate, cutoffDate))
    .orderBy(desc(adSpendLogs.spendDate), desc(adSpendLogs.createdAt));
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
    channelAttribution,
    totalProducts: productCountRows[0]?.count ?? 0,
  };
}
