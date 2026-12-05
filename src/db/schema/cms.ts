import {
  type AnyPgColumn,
  boolean,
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
import { menuLocationEnum, redirectEntityTypeEnum } from "./enums";

export const storeSettings = pgTable("store_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  singletonKey: varchar("singleton_key", { length: 32 }).notNull().unique().default("default"),
  storeName: varchar("store_name", { length: 150 }).notNull().default("Headless Store"),
  currencyCode: varchar("currency_code", { length: 10 }).notNull().default("BDT"),
  currencySymbol: varchar("currency_symbol", { length: 10 }).notNull().default("৳"),
  stockReservationMinutes: integer("stock_reservation_minutes").notNull().default(15),
  requirePrepaidDeliveryFee: boolean("require_prepaid_delivery_fee").notNull().default(false),
  refundsEnabled: boolean("refunds_enabled").notNull().default(true),
  returnWindowDays: integer("return_window_days").notNull().default(7),
  coinsPerCurrencyUnit: numeric("coins_per_currency_unit", {
    precision: 10,
    scale: 4,
  })
    .notNull()
    .default("0.0100"),
  coinRedemptionValue: numeric("coin_redemption_value", {
    precision: 10,
    scale: 4,
  })
    .notNull()
    .default("1.0000"),
  notificationsConfigJson: jsonb("notifications_config_json")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const navigationMenus = pgTable(
  "navigation_menus",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    location: menuLocationEnum("location").notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    urlOrPath: varchar("url_or_path", { length: 500 }).notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => navigationMenus.id, {
      onDelete: "cascade",
    }),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("navigation_menus_location_sort_idx").on(table.location, table.sortOrder),
  ]
);

export const heroSlides = pgTable(
  "hero_slides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    subtitle: text("subtitle"),
    desktopImageUrl: text("desktop_image_url").notNull(),
    mobileImageUrl: text("mobile_image_url"),
    ctaLabel: varchar("cta_label", { length: 80 }),
    ctaUrl: varchar("cta_url", { length: 500 }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("hero_slides_active_sort_idx").on(table.isActive, table.sortOrder)]
);

export const banners = pgTable(
  "banners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slotKey: varchar("slot_key", { length: 100 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    imageUrl: text("image_url").notNull(),
    targetUrl: varchar("target_url", { length: 500 }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("banners_slot_active_idx").on(table.slotKey, table.isActive)]
);

export const staticPages = pgTable("static_pages", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 180 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  contentHtml: text("content_html").notNull().default(""),
  seoTitle: varchar("seo_title", { length: 200 }),
  seoDescription: text("seo_description"),
  ogImageUrl: text("og_image_url"),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const slugRedirects = pgTable(
  "slug_redirects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: redirectEntityTypeEnum("entity_type").notNull(),
    oldSlug: varchar("old_slug", { length: 255 }).notNull(),
    newSlug: varchar("new_slug", { length: 255 }).notNull(),
    httpStatus: integer("http_status").notNull().default(301),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("slug_redirects_entity_old_uidx").on(table.entityType, table.oldSlug),
  ]
);

export const storefrontPopups = pgTable(
  "storefront_popups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    subtitle: text("subtitle"),
    imageUrl: text("image_url"),
    ctaLabel: varchar("cta_label", { length: 80 }),
    ctaUrl: varchar("cta_url", { length: 500 }),
    couponCode: varchar("coupon_code", { length: 60 }),
    triggerType: varchar("trigger_type", { length: 30 }).notNull().default("delay"),
    triggerValue: integer("trigger_value").notNull().default(5),
    frequency: varchar("frequency", { length: 30 }).notNull().default("once_per_session"),
    targetPage: varchar("target_page", { length: 40 }).notNull().default("all"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("storefront_popups_active_idx").on(table.isActive)]
);
