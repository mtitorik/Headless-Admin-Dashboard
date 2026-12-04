import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { analyticsEventTypeEnum } from "./enums";

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventType: analyticsEventTypeEnum("event_type").notNull(),
    productId: uuid("product_id"),
    variantId: uuid("variant_id"),
    orderId: uuid("order_id"),
    sessionId: varchar("session_id", { length: 128 }).notNull(),
    customerId: uuid("customer_id"),
    utmSource: varchar("utm_source", { length: 120 }),
    utmCampaign: varchar("utm_campaign", { length: 180 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("analytics_events_dedupe_idx").on(
      table.sessionId,
      table.productId,
      table.eventType,
      table.createdAt
    ),
    index("analytics_events_type_created_idx").on(table.eventType, table.createdAt),
    index("analytics_events_product_idx").on(table.productId),
  ]
);

export const adSpendLogs = pgTable(
  "ad_spend_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    spendDate: date("spend_date").notNull(),
    channel: varchar("channel", { length: 100 }).notNull(),
    campaignName: varchar("campaign_name", { length: 180 }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ad_spend_logs_date_channel_idx").on(table.spendDate, table.channel)]
);
