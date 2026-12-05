import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool, withTransaction } from "./index";
import {
  adSpendLogs,
  analyticsEvents,
  banners,
  brands,
  categories,
  courierShipments,
  customers,
  customerWallets,
  heroSlides,
  inventoryLevels,
  navigationMenus,
  orderItems,
  orders,
  productOptions,
  productReviews,
  products,
  productSpecs,
  productVariants,
  returnItems,
  returnProofs,
  returnRequests,
  shippingZones,
  staticPages,
  stockReservations,
  walletTransactions,
  warehouses,
} from "./schema";
import { writeAuditLog } from "../lib/audit";

async function seedDemo() {
  console.log("Seeding rich demo dataset into local PostgreSQL...");

  await withTransaction(async (tx) => {
    const [wh] = await tx
      .select()
      .from(warehouses)
      .where(eq(warehouses.isDefault, true))
      .limit(1);
    if (!wh) throw new Error("Default warehouse missing. Run `pnpm db:seed` first.");

    const zones = await tx.select().from(shippingZones);
    const dhakaZone = zones.find((z) => z.name === "Inside Dhaka") ?? zones[0];
    const outsideZone = zones.find((z) => z.name === "Outside Dhaka") ?? zones[0];

    // 1. Categories & Brands
    const catDefs = [
      { name: "Audio & Tech", slug: "audio-tech" },
      { name: "Apparel", slug: "apparel" },
      { name: "Accessories", slug: "accessories" },
    ];
    const catMap = new Map<string, string>();
    for (const c of catDefs) {
      const [existing] = await tx
        .select()
        .from(categories)
        .where(eq(categories.slug, c.slug))
        .limit(1);
      if (existing) {
        catMap.set(c.slug, existing.id);
      } else {
        const [created] = await tx
          .insert(categories)
          .values({ name: c.name, slug: c.slug, isActive: true })
          .returning();
        catMap.set(c.slug, created!.id);
      }
    }

    const brandDefs = [
      { name: "Sonix Studio", slug: "sonix-studio" },
      { name: "Nordic Loom", slug: "nordic-loom" },
    ];
    const brandMap = new Map<string, string>();
    for (const b of brandDefs) {
      const [existing] = await tx
        .select()
        .from(brands)
        .where(eq(brands.slug, b.slug))
        .limit(1);
      if (existing) {
        brandMap.set(b.slug, existing.id);
      } else {
        const [created] = await tx
          .insert(brands)
          .values({ name: b.name, slug: b.slug, isActive: true })
          .returning();
        brandMap.set(b.slug, created!.id);
      }
    }

    // 2. Products & Variants
    async function ensureProduct(def: {
      slug: string;
      title: string;
      catSlug: string;
      brandSlug: string;
      basePrice: string;
      costPrice: string;
      image: string;
      sku: string;
      optionValues: Record<string, string>;
      stock: number;
      lowThreshold: number;
    }) {
      let [prod] = await tx
        .select()
        .from(products)
        .where(eq(products.slug, def.slug))
        .limit(1);

      if (!prod) {
        const [created] = await tx
          .insert(products)
          .values({
            categoryId: catMap.get(def.catSlug)!,
            brandId: brandMap.get(def.brandSlug)!,
            title: def.title,
            slug: def.slug,
            descriptionHtml: `<p>${def.title} — crafted for everyday performance.</p>`,
            basePrice: def.basePrice,
            costPrice: def.costPrice,
            ogImageUrl: def.image,
            isActive: true,
            isFeatured: true,
          })
          .returning();
        prod = created!;

        await tx.insert(productOptions).values({
          productId: prod.id,
          name: Object.keys(def.optionValues)[0] ?? "Edition",
          valuesJson: [Object.values(def.optionValues)[0] ?? "Standard"],
        });
        await tx.insert(productSpecs).values([
          { productId: prod.id, specKey: "Warranty", specValue: "12 Months Official" },
          { productId: prod.id, specKey: "Dispatch", specValue: "Same-Day Inside Dhaka" },
        ]);
      }

      let [variant] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, def.sku))
        .limit(1);

      if (!variant) {
        const [createdVar] = await tx
          .insert(productVariants)
          .values({
            productId: prod.id,
            sku: def.sku,
            optionValuesJson: def.optionValues,
            price: def.basePrice,
            costPrice: def.costPrice,
            weightGrams: 350,
            imageUrl: def.image,
            isActive: true,
          })
          .returning();
        variant = createdVar!;

        await tx.insert(inventoryLevels).values({
          warehouseId: wh!.id,
          variantId: variant.id,
          availableQty: def.stock,
          reservedQty: 0,
          lowStockThreshold: def.lowThreshold,
        });
      }

      return { product: prod, variant };
    }

    const pHeadphone = await ensureProduct({
      slug: "studio-anc-headphones",
      title: "Studio ANC Wireless Headphones",
      catSlug: "audio-tech",
      brandSlug: "sonix-studio",
      basePrice: "4500.00",
      costPrice: "2800.00",
      image:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=400&q=80",
      sku: "SNX-ANC-BLK",
      optionValues: { Color: "Midnight Black" },
      stock: 18,
      lowThreshold: 5,
    });

    const pOvershirt = await ensureProduct({
      slug: "minimalist-canvas-overshirt",
      title: "Minimalist Canvas Overshirt",
      catSlug: "apparel",
      brandSlug: "nordic-loom",
      basePrice: "1850.00",
      costPrice: "980.00",
      image:
        "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=400&q=80",
      sku: "NLM-OVS-L-SND",
      optionValues: { Color: "Sand Beige", Size: "L" },
      stock: 3, // Low stock! Triggers Priority Queue alert
      lowThreshold: 5,
    });

    const pWatch = await ensureProduct({
      slug: "chronograph-field-watch",
      title: "Chronograph Field Watch",
      catSlug: "accessories",
      brandSlug: "nordic-loom",
      basePrice: "3200.00",
      costPrice: "1900.00",
      image:
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80",
      sku: "NLM-WTC-SLV",
      optionValues: { Finish: "Brushed Silver" },
      stock: 2, // Low stock!
      lowThreshold: 5,
    });

    // 3. Reviews (1 approved, 1 pending)
    const existingReviews = await tx.select().from(productReviews).limit(1);
    if (existingReviews.length === 0) {
      await tx.insert(productReviews).values([
        {
          productId: pHeadphone.product.id,
          reviewerName: "Arafat Rahman",
          rating: 5,
          comment: "Super crisp ANC and fast delivery inside Dhaka!",
          status: "approved",
        },
        {
          productId: pOvershirt.product.id,
          reviewerName: "Nadia Karim",
          rating: 4,
          comment: "Great heavy canvas fabric, fits true to size.",
          status: "pending",
        },
      ]);
    }

    // 4. Customers & Phone-Linked Wallets
    async function ensureCustomerAndWallet(def: {
      name: string;
      phone: string;
      email: string;
      credit: string;
      coins: number;
    }) {
      let [cust] = await tx
        .select()
        .from(customers)
        .where(eq(customers.phone, def.phone))
        .limit(1);
      if (!cust) {
        const [c] = await tx
          .insert(customers)
          .values({
            name: def.name,
            phone: def.phone,
            email: def.email,
            isVerified: true,
          })
          .returning();
        cust = c!;
      }

      let [wallet] = await tx
        .select()
        .from(customerWallets)
        .where(eq(customerWallets.phone, def.phone))
        .limit(1);
      if (!wallet) {
        const [w] = await tx
          .insert(customerWallets)
          .values({
            phone: def.phone,
            customerId: cust.id,
            creditBalance: def.credit,
            coinBalance: def.coins,
          })
          .returning();
        wallet = w!;

        await tx.insert(walletTransactions).values([
          {
            walletId: wallet.id,
            currencyType: "credit",
            deltaAmount: def.credit,
            balanceAfter: def.credit,
            reasonType: "refund_credit",
            note: "Initial store credit balance",
          },
          {
            walletId: wallet.id,
            currencyType: "coin",
            deltaAmount: `${def.coins}.00`,
            balanceAfter: `${def.coins}.00`,
            reasonType: "order_reward",
            note: "Loyalty coins earned on delivered order",
          },
        ]);
      }
      return { customer: cust, wallet };
    }

    const cArafat = await ensureCustomerAndWallet({
      name: "Arafat Rahman",
      phone: "+8801712345678",
      email: "arafat@example.com",
      credit: "450.00",
      coins: 120,
    });

    const cNadia = await ensureCustomerAndWallet({
      name: "Nadia Karim",
      phone: "+8801819876543",
      email: "nadia@example.com",
      credit: "200.00",
      coins: 65,
    });

    // 5. Orders Across All Lifecycle States
    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);
    const minsFromNow = (m: number) => new Date(now.getTime() + m * 60 * 1000);

    async function ensureOrder(orderNumber: string, builder: () => Promise<void>) {
      const [exists] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber))
        .limit(1);
      if (!exists) {
        await builder();
        console.log(`  + Seeded demo order: ${orderNumber}`);
      } else {
        console.log(`  = Demo order ${orderNumber} already exists`);
      }
    }

    // (A) DELIVERED / COMPLETED ORDER + Return Request with proof
    await ensureOrder("ORD-261204-DLV001", async () => {
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-DLV001",
          customerId: cArafat.customer.id,
          customerPhone: cArafat.customer.phone,
          customerName: cArafat.customer.name,
          shippingAddressJson: {
            recipientName: "Arafat Rahman",
            phone: "+8801712345678",
            addressLine: "House 24, Road 7, Dhanmondi, Dhaka 1205",
            city: "Dhaka",
          },
          shippingZoneId: dhakaZone?.id ?? null,
          subtotalAmount: "6350.00",
          discountAmount: "200.00",
          shippingFee: "70.00",
          actualDeliveryCost: "65.00",
          walletCreditUsed: "300.00",
          coinsRedeemed: 50,
          coinDiscountAmount: "50.00",
          totalAmount: "5870.00",
          paymentMethod: "hybrid",
          paymentStatus: "paid",
          orderStatus: "delivered",
          utmSource: "facebook",
          utmCampaign: "winter-launch",
          deliveredAt: hoursAgo(18),
          createdAt: hoursAgo(72),
        })
        .returning();

      const [oi1] = await tx
        .insert(orderItems)
        .values([
          {
            orderId: ord!.id,
            variantId: pHeadphone.variant.id,
            productTitleSnapshot: pHeadphone.product.title,
            variantLabelSnapshot: "Color: Midnight Black",
            skuSnapshot: pHeadphone.variant.sku,
            quantity: 1,
            unitPrice: "4500.00",
            costPriceSnapshot: "2800.00",
            lineTotal: "4500.00",
          },
          {
            orderId: ord!.id,
            variantId: pOvershirt.variant.id,
            productTitleSnapshot: pOvershirt.product.title,
            variantLabelSnapshot: "Color: Sand Beige / Size: L",
            skuSnapshot: pOvershirt.variant.sku,
            quantity: 1,
            unitPrice: "1850.00",
            costPriceSnapshot: "980.00",
            lineTotal: "1850.00",
          },
        ])
        .returning();

      await tx.insert(courierShipments).values({
        orderId: ord!.id,
        courierProvider: "steadfast",
        trackingCode: "SF-DLV8821A",
        codAmount: "0.00",
        courierStatus: "delivered",
        rawPayloadJson: { demo: true, status: "delivered" },
        bookedAt: hoursAgo(60),
        updatedAt: hoursAgo(18),
      });

      // Return request needing review (with WebP photo proof)
      const [ret] = await tx
        .insert(returnRequests)
        .values({
          orderId: ord!.id,
          requestType: "return",
          initiatedBy: "customer",
          status: "requested",
          reason: "Left earcup cushion had a minor scuff out of the box — requesting store credit.",
        })
        .returning();

      await tx.insert(returnItems).values({
        returnRequestId: ret!.id,
        orderItemId: oi1!.id,
        quantity: 1,
        restockItem: false,
      });

      await tx.insert(returnProofs).values({
        returnRequestId: ret!.id,
        mediaType: "image",
        mediaUrl:
          "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
        fileSizeBytes: 84210,
      });
    });

    // (B) SHIPPED / IN TRANSIT ORDER
    await ensureOrder("ORD-261204-SHP002", async () => {
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-SHP002",
          customerId: cNadia.customer.id,
          customerPhone: cNadia.customer.phone,
          customerName: cNadia.customer.name,
          shippingAddressJson: {
            recipientName: "Nadia Karim",
            phone: "+8801819876543",
            addressLine: "Flat 5B, Gulshan Avenue, Dhaka 1212",
            city: "Dhaka",
          },
          shippingZoneId: dhakaZone?.id ?? null,
          subtotalAmount: "3200.00",
          discountAmount: "0.00",
          shippingFee: "0.00",
          actualDeliveryCost: "70.00",
          walletCreditUsed: "0.00",
          coinsRedeemed: 0,
          coinDiscountAmount: "0.00",
          totalAmount: "3200.00",
          paymentMethod: "online",
          paymentStatus: "paid",
          orderStatus: "shipped",
          utmSource: "google",
          utmCampaign: "search-brand",
          createdAt: hoursAgo(26),
        })
        .returning();

      await tx.insert(orderItems).values({
        orderId: ord!.id,
        variantId: pWatch.variant.id,
        productTitleSnapshot: pWatch.product.title,
        variantLabelSnapshot: "Finish: Brushed Silver",
        skuSnapshot: pWatch.variant.sku,
        quantity: 1,
        unitPrice: "3200.00",
        costPriceSnapshot: "1900.00",
        lineTotal: "3200.00",
      });

      await tx.insert(courierShipments).values({
        orderId: ord!.id,
        courierProvider: "pathao",
        trackingCode: "PT-9941C2B0",
        codAmount: "0.00",
        courierStatus: "in_transit",
        rawPayloadJson: { demo: true, status: "in_transit" },
        bookedAt: hoursAgo(12),
        updatedAt: hoursAgo(4),
      });
    });

    // (C) CONFIRMED (UNBOOKED) ORDER — ready for 1-click courier booking
    await ensureOrder("ORD-261204-CNF003", async () => {
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-CNF003",
          customerId: null,
          customerPhone: "+8801911223344",
          customerName: "Tanvir Hasan",
          shippingAddressJson: {
            recipientName: "Tanvir Hasan",
            phone: "+8801911223344",
            addressLine: "14 Agrabad Commercial Area, Chattogram",
            city: "Chattogram",
          },
          shippingZoneId: outsideZone?.id ?? null,
          subtotalAmount: "3700.00",
          discountAmount: "0.00",
          shippingFee: "130.00",
          totalAmount: "3830.00",
          paymentMethod: "cod",
          paymentStatus: "unpaid",
          orderStatus: "confirmed",
          utmSource: "facebook",
          createdAt: hoursAgo(5),
        })
        .returning();

      await tx.insert(orderItems).values({
        orderId: ord!.id,
        variantId: pOvershirt.variant.id,
        productTitleSnapshot: pOvershirt.product.title,
        variantLabelSnapshot: "Color: Sand Beige / Size: L",
        skuSnapshot: pOvershirt.variant.sku,
        quantity: 2,
        unitPrice: "1850.00",
        costPriceSnapshot: "980.00",
        lineTotal: "3700.00",
      });
    });

    // (D) PENDING DELIVERY FEE ORDER + ACTIVE STOCK RESERVATION LOCK
    await ensureOrder("ORD-261204-FEE004", async () => {
      const expiresAt = minsFromNow(14);
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-FEE004",
          customerId: null,
          customerPhone: "+8801677889900",
          customerName: "Sadia Afrin",
          shippingAddressJson: {
            recipientName: "Sadia Afrin",
            phone: "+8801677889900",
            addressLine: "Zindabazar Main Road, Sylhet",
            city: "Sylhet",
          },
          shippingZoneId: outsideZone?.id ?? null,
          subtotalAmount: "4500.00",
          discountAmount: "0.00",
          shippingFee: "130.00",
          totalAmount: "4630.00",
          paymentMethod: "cod",
          paymentStatus: "pending_delivery_fee",
          orderStatus: "pending_delivery_fee",
          reservationExpiresAt: expiresAt,
          createdAt: hoursAgo(0.1),
        })
        .returning();

      await tx.insert(orderItems).values({
        orderId: ord!.id,
        variantId: pHeadphone.variant.id,
        productTitleSnapshot: pHeadphone.product.title,
        variantLabelSnapshot: "Color: Midnight Black",
        skuSnapshot: pHeadphone.variant.sku,
        quantity: 1,
        unitPrice: "4500.00",
        costPriceSnapshot: "2800.00",
        lineTotal: "4500.00",
      });

      await tx.insert(stockReservations).values({
        variantId: pHeadphone.variant.id,
        warehouseId: wh.id,
        checkoutSessionId: `demo-lock-${ord!.id}`,
        orderId: ord!.id,
        quantity: 1,
        expiresAt,
        status: "active",
      });
    });

    // (E) PENDING RESTOCK INSPECTION (RTO / FAILED DELIVERY)
    await ensureOrder("ORD-261204-RTO005", async () => {
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-RTO005",
          customerId: null,
          customerPhone: "+8801555443322",
          customerName: "Mahmudul Islam",
          shippingAddressJson: {
            recipientName: "Mahmudul Islam",
            phone: "+8801555443322",
            addressLine: "Sector 11, Uttara, Dhaka 1230",
            city: "Dhaka",
          },
          shippingZoneId: dhakaZone?.id ?? null,
          subtotalAmount: "1850.00",
          discountAmount: "0.00",
          shippingFee: "70.00",
          actualDeliveryCost: "110.00",
          totalAmount: "1920.00",
          paymentMethod: "cod",
          paymentStatus: "unpaid",
          orderStatus: "pending_restock_inspection",
          utmSource: "facebook",
          createdAt: hoursAgo(96),
        })
        .returning();

      await tx.insert(orderItems).values({
        orderId: ord!.id,
        variantId: pOvershirt.variant.id,
        productTitleSnapshot: pOvershirt.product.title,
        variantLabelSnapshot: "Color: Sand Beige / Size: L",
        skuSnapshot: pOvershirt.variant.sku,
        quantity: 1,
        unitPrice: "1850.00",
        costPriceSnapshot: "980.00",
        lineTotal: "1850.00",
      });

      await tx.insert(courierShipments).values({
        orderId: ord!.id,
        courierProvider: "redx",
        trackingCode: "RX-RTO5512D",
        codAmount: "1920.00",
        courierStatus: "rto",
        rawPayloadJson: { demo: true, reason: "Customer unreachable after 3 attempts" },
        bookedAt: hoursAgo(80),
        updatedAt: hoursAgo(8),
      });
    });

    // (F) CANCELLED / FAILED ORDER (Reservation Timer Expired)
    await ensureOrder("ORD-261204-CXL006", async () => {
      const [ord] = await tx
        .insert(orders)
        .values({
          orderNumber: "ORD-261204-CXL006",
          customerId: null,
          customerPhone: "+8801799001122",
          customerName: "Farhan Kabir",
          shippingAddressJson: {
            recipientName: "Farhan Kabir",
            phone: "+8801799001122",
            addressLine: "Mirpur 10, Dhaka 1216",
            city: "Dhaka",
          },
          shippingZoneId: dhakaZone?.id ?? null,
          subtotalAmount: "3200.00",
          discountAmount: "0.00",
          shippingFee: "70.00",
          totalAmount: "3270.00",
          paymentMethod: "online",
          paymentStatus: "unpaid",
          orderStatus: "cancelled",
          reservationExpiresAt: hoursAgo(23),
          createdAt: hoursAgo(24),
        })
        .returning();

      await tx.insert(orderItems).values({
        orderId: ord!.id,
        variantId: pWatch.variant.id,
        productTitleSnapshot: pWatch.product.title,
        variantLabelSnapshot: "Finish: Brushed Silver",
        skuSnapshot: pWatch.variant.sku,
        quantity: 1,
        unitPrice: "3200.00",
        costPriceSnapshot: "1900.00",
        lineTotal: "3200.00",
      });
    });

    // 6. Typed CMS Demo Entries
    const existingMenus = await tx.select().from(navigationMenus).limit(1);
    if (existingMenus.length === 0) {
      await tx.insert(navigationMenus).values([
        { location: "header", label: "Shop All", urlOrPath: "/shop", sortOrder: 1 },
        { location: "header", label: "Audio & Tech", urlOrPath: "/category/audio-tech", sortOrder: 2 },
        { location: "footer", label: "Return Policy", urlOrPath: "/pages/return-policy", sortOrder: 1 },
      ]);
      await tx.insert(heroSlides).values({
        title: "Winter Studio Collection",
        subtitle: "Minimalist gear with same-day Dhaka dispatch.",
        desktopImageUrl:
          "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1200&q=80",
        ctaLabel: "Explore Now",
        ctaUrl: "/shop",
        isActive: true,
      });
      await tx.insert(banners).values({
        slotKey: "home_top_banner",
        title: "Free Shipping Over ৳2,500 Inside Dhaka",
        imageUrl:
          "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1200&q=80",
        targetUrl: "/shop",
        isActive: true,
      });
      await tx.insert(staticPages).values({
        slug: "return-policy",
        title: "7-Day Easy Return & Exchange Policy",
        contentHtml: "<p>Returns and exchanges are accepted within 7 days of delivery with photo/video proof.</p>",
        seoTitle: "Return Policy",
        isPublished: true,
      });
    }

    // 7. Analytics Funnel Events & Ad Spend Logs
    const existingEvents = await tx.select().from(analyticsEvents).limit(1);
    if (existingEvents.length === 0) {
      const funnelSeed: Array<typeof analyticsEvents.$inferInsert> = [];
      for (let i = 0; i < 42; i++) {
        const sid = `sess-demo-${i}`;
        const cid = i % 3 === 0 ? cArafat.customer.id : null;
        const pid =
          i % 3 === 0
            ? pHeadphone.product.id
            : i % 3 === 1
              ? pOvershirt.product.id
              : pWatch.product.id;

        funnelSeed.push({
          eventType: "product_impression",
          productId: pid,
          sessionId: sid,
          customerId: cid,
          utmSource: i % 2 === 0 ? "facebook" : "google",
        });
        if (i < 28) {
          funnelSeed.push({
            eventType: "product_view",
            productId: pid,
            sessionId: sid,
            customerId: cid,
          });
        }
        if (i < 15) {
          funnelSeed.push({
            eventType: "wishlist_add",
            productId: pid,
            sessionId: sid,
            customerId: cid,
          });
        }
        if (i < 12) {
          funnelSeed.push({
            eventType: "cart_add",
            productId: pid,
            sessionId: sid,
            customerId: cid,
          });
        }
        if (i < 7) {
          funnelSeed.push({
            eventType: "checkout_start",
            productId: pid,
            sessionId: sid,
            customerId: cid,
          });
        }
        if (i < 4) {
          funnelSeed.push({
            eventType: "purchase",
            productId: pid,
            sessionId: sid,
            customerId: cid,
          });
        }
      }
      await tx.insert(analyticsEvents).values(funnelSeed);
    }

    const existingSpend = await tx.select().from(adSpendLogs).limit(1);
    if (existingSpend.length === 0) {
      const today = now.toISOString().slice(0, 10);
      await tx.insert(adSpendLogs).values([
        {
          spendDate: today,
          channel: "facebook",
          campaignName: "Winter Launch Retargeting",
          amount: "850.00",
          notes: "Meta carousel ads",
        },
        {
          spendDate: today,
          channel: "google",
          campaignName: "Brand Search Exact",
          amount: "420.00",
          notes: "Google Search CPC",
        },
      ]);
    }

    await writeAuditLog(tx, {
      actorType: "system",
      actorId: "seed-demo",
      action: "DEMO_DATASET_SEEDED",
      entityType: "system",
      entityId: "demo",
      afterJson: { ordersSeeded: 6, productsSeeded: 3 },
    });
  });

  console.log("Demo data seeded successfully!");
}

seedDemo()
  .catch((err) => {
    console.error("Demo seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
