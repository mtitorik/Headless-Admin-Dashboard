import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  adSpendLogs,
  analyticsEvents,
  orderItems,
  orders,
  products,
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

export async function getAnalyticsOverview(days = 30) {
  const safeDays = Math.min(Math.max(1, days), 365);
  const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const sinceDateStr = since.toISOString().slice(0, 10);

  // 1. Funnel counts split by logged-in vs guest
  const funnelResult = await db.execute(sql`
    SELECT
      event_type,
      COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS logged_in_count,
      COUNT(*) FILTER (WHERE customer_id IS NULL)::int AS guest_count,
      COUNT(*)::int AS total_count
    FROM analytics_events
    WHERE created_at >= ${since}
    GROUP BY event_type
  `);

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

  // 2. Attributed Conversion Windows (7-day and 30-day after wishlist/cart/checkout -> purchase)
  const attributionResult = await db.execute(sql`
    WITH intents AS (
      SELECT
        COALESCE(customer_id::text, session_id) AS actor_key,
        event_type,
        MIN(created_at) AS first_intent_at
      FROM analytics_events
      WHERE event_type IN ('wishlist_add', 'cart_add', 'checkout_start')
        AND created_at >= ${since}
      GROUP BY 1, 2
    ),
    purchases AS (
      SELECT
        COALESCE(customer_id::text, session_id) AS actor_key,
        created_at AS purchased_at
      FROM analytics_events
      WHERE event_type = 'purchase'
        AND created_at >= ${since}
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
  `);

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

  // 3. Product-level funnel breakdown (top 20 products)
  const productFunnelResult = await db.execute(sql`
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
    WHERE e.created_at >= ${since} AND e.product_id IS NOT NULL
    GROUP BY e.product_id, p.title
    ORDER BY views DESC, impressions DESC
    LIMIT 20
  `);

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
  const periodOrders = await db
    .select()
    .from(orders)
    .where(gte(orders.createdAt, since));

  const validOrders = periodOrders.filter((o) => o.orderStatus !== "cancelled");
  const validOrderIds = validOrders.map((o) => o.id);

  const periodOrderItems =
    validOrderIds.length > 0
      ? await db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.orderId, validOrderIds))
      : [];

  const periodAdSpend = await db
    .select()
    .from(adSpendLogs)
    .where(gte(adSpendLogs.spendDate, sinceDateStr));

  let grossRevenue = 0;
  let discounts = 0;
  let coinRedemptionValue = 0;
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
      grossRevenue += subtotal + shippingFee;
      discounts += discount;
      coinRedemptionValue += coinDisc;
      // Subsidized shipping loss if actual courier cost > customer shipping_fee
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

  let cogs = 0;
  for (const item of periodOrderItems) {
    if (returnedOrderIds.has(item.orderId)) continue;
    cogs += Number.parseFloat(item.costPriceSnapshot) * item.quantity;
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

  const netRevenue = grossRevenue - discounts - coinRedemptionValue;
  const netProfit = netRevenue - cogs - deliveryLoss - adSpend;
  const netMarginPct =
    netRevenue > 0 ? Number(((netProfit / netRevenue) * 100).toFixed(2)) : 0;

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

  // Also return active product count for context
  const productCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products);

  return {
    periodDays: safeDays,
    profitability: {
      orderCount: validOrders.length - rtoCount,
      rtoCount,
      grossRevenue: toNumericString(grossRevenue),
      discounts: toNumericString(discounts),
      coinRedemptionValue: toNumericString(coinRedemptionValue),
      netRevenue: toNumericString(netRevenue),
      cogs: toNumericString(cogs),
      deliveryLoss: toNumericString(deliveryLoss),
      adSpend: toNumericString(adSpend),
      netProfit: toNumericString(netProfit),
      netMarginPct,
    },
    funnel,
    attributedWindows,
    productFunnel,
    channelAttribution,
    totalProducts: productCountRows[0]?.count ?? 0,
  };
}
