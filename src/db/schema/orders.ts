import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { categories, collections, productVariants } from "./catalog";
import { customers } from "./customers";
import {
  orderStatusEnum,
  paymentMethodEnum,
  paymentStatusEnum,
  proofMediaTypeEnum,
  refundMethodEnum,
  returnInitiatedByEnum,
  returnRequestTypeEnum,
  returnStatusEnum,
  shippingRateTypeEnum,
} from "./enums";

export interface ShippingAddressSnapshot {
  recipientName: string;
  phone: string;
  addressLine: string;
  city?: string;
  area?: string;
  postalCode?: string;
  notes?: string;
}

export const shippingZones = pgTable("shipping_zones", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  regionsJson: jsonb("regions_json").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shippingRates = pgTable(
  "shipping_rates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => shippingZones.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    rateType: shippingRateTypeEnum("rate_type").notNull().default("flat"),
    baseFee: numeric("base_fee", { precision: 12, scale: 2 }).notNull(),
    perKgFee: numeric("per_kg_fee", { precision: 12, scale: 2 }),
    freeAboveAmount: numeric("free_above_amount", { precision: 12, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("shipping_rates_zone_idx").on(table.zoneId)]
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderNumber: varchar("order_number", { length: 40 }).notNull().unique(),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    customerPhone: varchar("customer_phone", { length: 32 }).notNull(),
    customerName: varchar("customer_name", { length: 150 }).notNull(),
    shippingAddressJson: jsonb("shipping_address_json")
      .$type<ShippingAddressSnapshot>()
      .notNull(),
    shippingZoneId: uuid("shipping_zone_id").references(() => shippingZones.id, {
      onDelete: "set null",
    }),
    subtotalAmount: numeric("subtotal_amount", { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    shippingFee: numeric("shipping_fee", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    actualDeliveryCost: numeric("actual_delivery_cost", { precision: 12, scale: 2 }),
    walletCreditUsed: numeric("wallet_credit_used", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    coinsRedeemed: integer("coins_redeemed").notNull().default(0),
    coinDiscountAmount: numeric("coin_discount_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull().default("cod"),
    paymentStatus: paymentStatusEnum("payment_status").notNull().default("unpaid"),
    orderStatus: orderStatusEnum("order_status").notNull().default("pending"),
    utmSource: varchar("utm_source", { length: 120 }),
    utmMedium: varchar("utm_medium", { length: 120 }),
    utmCampaign: varchar("utm_campaign", { length: 180 }),
    couponCode: varchar("coupon_code", { length: 60 }),
    offerId: uuid("offer_id"),
    internalNotes: text("internal_notes"),
    reservationExpiresAt: timestamp("reservation_expires_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    parentOrderId: uuid("parent_order_id").references((): AnyPgColumn => orders.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("orders_customer_phone_idx").on(table.customerPhone),
    index("orders_status_created_idx").on(table.orderStatus, table.createdAt),
    index("orders_reservation_expires_idx").on(table.reservationExpiresAt),
    index("orders_parent_idx").on(table.parentOrderId),
  ]
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    productTitleSnapshot: varchar("product_title_snapshot", { length: 255 }).notNull(),
    variantLabelSnapshot: varchar("variant_label_snapshot", { length: 255 }).notNull(),
    skuSnapshot: varchar("sku_snapshot", { length: 100 }).notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    costPriceSnapshot: numeric("cost_price_snapshot", { precision: 12, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index("order_items_order_idx").on(table.orderId),
    check("order_items_qty_pos", sql`${table.quantity} > 0`),
  ]
);

export const courierShipments = pgTable(
  "courier_shipments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    courierProvider: varchar("courier_provider", { length: 64 }).notNull(),
    trackingCode: varchar("tracking_code", { length: 128 }).notNull().unique(),
    codAmount: numeric("cod_amount", { precision: 12, scale: 2 }).notNull().default("0.00"),
    courierStatus: varchar("courier_status", { length: 64 }).notNull().default("booked"),
    rawPayloadJson: jsonb("raw_payload_json").$type<Record<string, unknown>>().notNull().default({}),
    bookedAt: timestamp("booked_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("courier_shipments_order_idx").on(table.orderId)]
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: varchar("provider", { length: 64 }).notNull(),
    eventId: varchar("event_id", { length: 160 }).notNull(),
    eventType: varchar("event_type", { length: 80 }).notNull(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("webhook_events_provider_event_uidx").on(table.provider, table.eventId),
  ]
);

export const returnRequests = pgTable(
  "return_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    requestType: returnRequestTypeEnum("request_type").notNull(),
    initiatedBy: returnInitiatedByEnum("initiated_by").notNull(),
    status: returnStatusEnum("status").notNull().default("requested"),
    reason: text("reason").notNull(),
    refundMethod: refundMethodEnum("refund_method"),
    refundAmount: numeric("refund_amount", { precision: 12, scale: 2 }),
    payoutReference: varchar("payout_reference", { length: 160 }),
    exchangeOrderId: uuid("exchange_order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("return_requests_order_idx").on(table.orderId),
    index("return_requests_status_idx").on(table.status),
  ]
);

export const returnItems = pgTable(
  "return_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    returnRequestId: uuid("return_request_id")
      .notNull()
      .references(() => returnRequests.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    restockItem: boolean("restock_item").notNull().default(false),
    exchangeVariantId: uuid("exchange_variant_id").references(() => productVariants.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("return_items_request_idx").on(table.returnRequestId),
    check("return_items_qty_pos", sql`${table.quantity} > 0`),
  ]
);

export const returnProofs = pgTable(
  "return_proofs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    returnRequestId: uuid("return_request_id")
      .notNull()
      .references(() => returnRequests.id, { onDelete: "cascade" }),
    mediaType: proofMediaTypeEnum("media_type").notNull(),
    mediaUrl: text("media_url").notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("return_proofs_request_idx").on(table.returnRequestId)]
);

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 200 }).notNull().unique(),
    offerType: varchar("offer_type", { length: 40 }).notNull().default("flash_sale"),
    discountType: varchar("discount_type", { length: 20 }).notNull().default("percentage"),
    discountValue: numeric("discount_value", { precision: 12, scale: 2 }).notNull(),
    badgeText: varchar("badge_text", { length: 80 }),
    targetCategoryId: uuid("target_category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    targetCollectionId: uuid("target_collection_id").references(() => collections.id, {
      onDelete: "set null",
    }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("offers_active_idx").on(table.isActive)]
);

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 60 }).notNull().unique(),
    description: text("description"),
    discountType: varchar("discount_type", { length: 20 }).notNull().default("percentage"),
    discountValue: numeric("discount_value", { precision: 12, scale: 2 }).notNull(),
    minOrderAmount: numeric("min_order_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    maxDiscountAmount: numeric("max_discount_amount", { precision: 12, scale: 2 }),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").notNull().default(0),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("coupons_active_idx").on(table.isActive)]
);
