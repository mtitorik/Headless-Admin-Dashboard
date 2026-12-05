import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { pool, withTransaction } from "./index";
import {
  adSpendLogs,
  analyticsEvents,
  courierShipments,
  customers,
  orderItems,
  orders,
  products,
  productVariants,
  shippingZones,
} from "./schema";

/** Deterministic pseudo-random helper so data looks organic & realistic */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

async function seedSixMonths() {
  console.log("Seeding 6-month (180-day) historical demo analytics, orders & ad spend...");

  await withTransaction(async (tx) => {
    // Check if already seeded
    const existingHist = await tx.execute(
      sql`SELECT COUNT(*)::int AS cnt FROM orders WHERE order_number LIKE 'ORD-HIST-%'`
    );
    const existingCount = Number(
      (existingHist.rows[0] as { cnt?: number } | undefined)?.cnt ?? 0
    );
    if (existingCount > 0) {
      console.log(`  = Found ${existingCount} existing historical orders. Skipping duplicate insert.`);
      return;
    }

    const allVariants = await tx
      .select({ variant: productVariants, product: products })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id));

    if (allVariants.length === 0) {
      throw new Error("No products/variants found. Run `pnpm tsx src/db/seed-demo.ts` first.");
    }

    const allCustomers = await tx.select().from(customers);
    const allZones = await tx.select().from(shippingZones);
    const dhakaZone = allZones.find((z) => z.name === "Inside Dhaka") ?? allZones[0];
    const outsideZone = allZones.find((z) => z.name === "Outside Dhaka") ?? allZones[0];

    const now = new Date();
    const TOTAL_DAYS = 180;
    const channels = ["facebook", "google", "instagram", "direct"] as const;
    const couriers = ["steadfast", "pathao", "redx"] as const;

    const eventsBatch: Array<typeof analyticsEvents.$inferInsert> = [];
    const adSpendBatch: Array<typeof adSpendLogs.$inferInsert> = [];
    let ordersCreated = 0;

    for (let daysAgo = TOTAL_DAYS - 1; daysAgo >= 0; daysAgo--) {
      const dayDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      const dateStr = dayDate.toISOString().slice(0, 10);
      const progress = (TOTAL_DAYS - daysAgo) / TOTAL_DAYS; // 0.0 -> 1.0 growth factor
      const dayOfWeek = dayDate.getUTCDay();
      const weekendBoost = dayOfWeek === 5 || dayOfWeek === 6 ? 1.28 : 1.0;
      const r1 = seededRand(daysAgo * 7 + 1);
      const r2 = seededRand(daysAgo * 13 + 3);

      // 1. Daily Funnel Events (scales organically from ~4 views/day 6mo ago to ~18 views/day now)
      const impressionsCount = Math.round((5 + progress * 18 + r1 * 6) * weekendBoost);
      const viewsCount = Math.max(2, Math.round(impressionsCount * (0.58 + r2 * 0.14)));
      const wishlistsCount = Math.max(1, Math.round(viewsCount * (0.28 + r1 * 0.1)));
      const cartsCount = Math.max(1, Math.round(viewsCount * (0.22 + r2 * 0.1)));
      const checkoutsCount = Math.max(0, Math.round(cartsCount * (0.52 + r1 * 0.15)));
      const purchasesCount = Math.max(0, Math.round(checkoutsCount * (0.55 + r2 * 0.2)));

      for (let i = 0; i < impressionsCount; i++) {
        const sid = `hist-${dateStr}-s${i}`;
        const picked = allVariants[(daysAgo + i) % allVariants.length]!;
        const isMember = i % 3 === 0 && allCustomers.length > 0;
        const cid = isMember ? allCustomers[i % allCustomers.length]!.id : null;
        const utm = channels[(daysAgo + i) % channels.length]!;
        const ts = new Date(
          dayDate.getTime() - Math.floor(seededRand(daysAgo * 100 + i) * 10) * 3600 * 1000
        );

        eventsBatch.push({
          eventType: "product_impression",
          productId: picked.product.id,
          variantId: picked.variant.id,
          sessionId: sid,
          customerId: cid,
          utmSource: utm,
          createdAt: ts,
        });
        if (i < viewsCount) {
          eventsBatch.push({
            eventType: "product_view",
            productId: picked.product.id,
            variantId: picked.variant.id,
            sessionId: sid,
            customerId: cid,
            utmSource: utm,
            createdAt: new Date(ts.getTime() + 20_000),
          });
        }
        if (i < wishlistsCount) {
          eventsBatch.push({
            eventType: "wishlist_add",
            productId: picked.product.id,
            variantId: picked.variant.id,
            sessionId: sid,
            customerId: cid,
            utmSource: utm,
            createdAt: new Date(ts.getTime() + 45_000),
          });
        }
        if (i < cartsCount) {
          eventsBatch.push({
            eventType: "cart_add",
            productId: picked.product.id,
            variantId: picked.variant.id,
            sessionId: sid,
            customerId: cid,
            utmSource: utm,
            createdAt: new Date(ts.getTime() + 75_000),
          });
        }
        if (i < checkoutsCount) {
          eventsBatch.push({
            eventType: "checkout_start",
            productId: picked.product.id,
            variantId: picked.variant.id,
            sessionId: sid,
            customerId: cid,
            utmSource: utm,
            createdAt: new Date(ts.getTime() + 120_000),
          });
        }
        if (i < purchasesCount) {
          eventsBatch.push({
            eventType: "purchase",
            productId: picked.product.id,
            variantId: picked.variant.id,
            sessionId: sid,
            customerId: cid,
            utmSource: utm,
            createdAt: new Date(ts.getTime() + 240_000),
          });
        }
      }

      // 2. Daily Ad Spend (Facebook & Google — scales gently with growth)
      const fbSpend = Math.round((320 + progress * 480 + r1 * 120) * weekendBoost);
      const ggSpend = Math.round((180 + progress * 260 + r2 * 90) * weekendBoost);
      adSpendBatch.push(
        {
          spendDate: dateStr,
          channel: "facebook",
          campaignName: daysAgo < 45 ? "Winter Scaling CBO" : "Evergreen Retargeting",
          amount: fbSpend.toFixed(2),
          notes: "Historical daily Meta spend",
        },
        {
          spendDate: dateStr,
          channel: "google",
          campaignName: "Brand & Shopping Search",
          amount: ggSpend.toFixed(2),
          notes: "Historical daily Google Ads spend",
        }
      );

      // 3. Realistic Historical Orders (~1 every 1-2 days earlier, 1-2/day recently)
      const dailyOrderCount =
        daysAgo < 30
          ? r1 > 0.35
            ? 1
            : 0
          : daysAgo < 90
            ? r1 > 0.55
              ? 1
              : 0
            : r1 > 0.72
              ? 1
              : 0;

      for (let k = 0; k < dailyOrderCount; k++) {
        ordersCreated++;
        const picked = allVariants[(daysAgo + k) % allVariants.length]!;
        const qty = r2 > 0.7 ? 2 : 1;
        const unitPrice = Number.parseFloat(picked.variant.price);
        const subtotal = unitPrice * qty;
        const isDhaka = (daysAgo + k) % 3 !== 0;
        const shippingFee = subtotal >= 3500 ? 0 : isDhaka ? 70 : 130;
        const actualDelCost = isDhaka ? 65 : 120;
        const discount = r1 > 0.75 ? 150 : 0;
        const coinsRedeemed = r2 > 0.8 ? 50 : 0;
        const total = Math.max(0, subtotal + shippingFee - discount - coinsRedeemed);

        const isRto = ordersCreated % 11 === 0;
        const isCancelled = !isRto && ordersCreated % 13 === 0;
        const orderStatus = isCancelled
          ? "cancelled"
          : isRto
            ? "returned"
            : "delivered";
        const paymentStatus = isCancelled || isRto ? "unpaid" : "paid";
        const utm = channels[(daysAgo + k) % channels.length]!;
        const cust =
          allCustomers.length > 0 && ordersCreated % 2 === 0
            ? allCustomers[ordersCreated % allCustomers.length]!
            : null;
        const phone = cust?.phone ?? `+88017${String(10000000 + ordersCreated * 7919).slice(0, 8)}`;
        const name = cust?.name ?? `Customer #${ordersCreated}`;
        const orderNum = `ORD-HIST-${dateStr.replace(/-/g, "").slice(2)}-${String(k + 1).padStart(2, "0")}`;

        const [ord] = await tx
          .insert(orders)
          .values({
            orderNumber: orderNum,
            customerId: cust?.id ?? null,
            customerPhone: phone,
            customerName: name,
            shippingAddressJson: {
              recipientName: name,
              phone,
              addressLine: isDhaka ? "Dhanmondi, Dhaka" : "Agrabad, Chattogram",
              city: isDhaka ? "Dhaka" : "Chattogram",
            },
            shippingZoneId: (isDhaka ? dhakaZone : outsideZone)?.id ?? null,
            subtotalAmount: subtotal.toFixed(2),
            discountAmount: discount.toFixed(2),
            shippingFee: shippingFee.toFixed(2),
            actualDeliveryCost: actualDelCost.toFixed(2),
            walletCreditUsed: "0.00",
            coinsRedeemed,
            coinDiscountAmount: coinsRedeemed.toFixed(2),
            totalAmount: total.toFixed(2),
            paymentMethod: ordersCreated % 3 === 0 ? "online" : "cod",
            paymentStatus,
            orderStatus,
            utmSource: utm,
            deliveredAt:
              orderStatus === "delivered"
                ? new Date(dayDate.getTime() + 36 * 3600 * 1000)
                : null,
            createdAt: dayDate,
            updatedAt: dayDate,
          })
          .returning();

        await tx.insert(orderItems).values({
          orderId: ord!.id,
          variantId: picked.variant.id,
          productTitleSnapshot: picked.product.title,
          variantLabelSnapshot:
            Object.entries(picked.variant.optionValuesJson)
              .map(([optK, optV]) => `${optK}: ${optV}`)
              .join(" / ") || "Default",
          skuSnapshot: picked.variant.sku,
          quantity: qty,
          unitPrice: picked.variant.price,
          costPriceSnapshot: picked.variant.costPrice,
          lineTotal: subtotal.toFixed(2),
        });

        if (!isCancelled) {
          const provider = couriers[ordersCreated % couriers.length]!;
          await tx.insert(courierShipments).values({
            orderId: ord!.id,
            courierProvider: provider,
            trackingCode: `${provider.slice(0, 2).toUpperCase()}-H${String(ordersCreated).padStart(5, "0")}`,
            codAmount: paymentStatus === "paid" ? "0.00" : total.toFixed(2),
            courierStatus: isRto ? "returned" : "delivered",
            rawPayloadJson: { historicalDemo: true },
            bookedAt: dayDate,
            updatedAt: dayDate,
          });
        }
      }
    }

    // Batch insert funnel events in chunks of 500
    for (let i = 0; i < eventsBatch.length; i += 500) {
      await tx.insert(analyticsEvents).values(eventsBatch.slice(i, i + 500));
    }

    // Batch insert ad spend logs in chunks of 200
    for (let i = 0; i < adSpendBatch.length; i += 200) {
      await tx.insert(adSpendLogs).values(adSpendBatch.slice(i, i + 200));
    }

    console.log(
      `  + Seeded ${ordersCreated} historical orders, ${eventsBatch.length} funnel events, and ${adSpendBatch.length} ad spend logs across the last 180 days.`
    );
  });

  console.log("6-month historical demo seed complete!");
}

seedSixMonths()
  .catch((err) => {
    console.error("6-month seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
