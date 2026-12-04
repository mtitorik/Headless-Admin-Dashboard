import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { products, productVariants } from "./catalog";
import { riskFlagEnum, walletCurrencyEnum, walletReasonEnum } from "./enums";

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 150 }).notNull(),
    phone: varchar("phone", { length: 32 }).notNull().unique(),
    email: varchar("email", { length: 255 }),
    passwordHash: text("password_hash"),
    isVerified: boolean("is_verified").notNull().default(false),
    riskFlag: riskFlagEnum("risk_flag").notNull().default("normal"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("customers_email_idx").on(table.email)]
);

export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 64 }).notNull().default("Home"),
    recipientName: varchar("recipient_name", { length: 150 }).notNull(),
    phone: varchar("phone", { length: 32 }).notNull(),
    addressLine: text("address_line").notNull(),
    zoneId: uuid("zone_id"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("customer_addresses_customer_idx").on(table.customerId)]
);

export const customerOtpCodes = pgTable(
  "customer_otp_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: varchar("phone", { length: 32 }).notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    purpose: varchar("purpose", { length: 32 }).notNull().default("login"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("customer_otp_phone_idx").on(table.phone, table.expiresAt)]
);

/**
 * Anchored to canonical normalized phone number so both guests and registered
 * customers can inspect & redeem Store Credit and Loyalty Coins via OTP.
 */
export const customerWallets = pgTable(
  "customer_wallets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: varchar("phone", { length: 32 }).notNull().unique(),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    creditBalance: numeric("credit_balance", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    coinBalance: integer("coin_balance").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("customer_wallets_customer_idx").on(table.customerId),
    check("customer_wallets_credit_non_neg", sql`${table.creditBalance} >= 0`),
    check("customer_wallets_coin_non_neg", sql`${table.coinBalance} >= 0`),
  ]
);

/**
 * Append-only wallet ledger.
 */
export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => customerWallets.id, { onDelete: "restrict" }),
    currencyType: walletCurrencyEnum("currency_type").notNull(),
    deltaAmount: numeric("delta_amount", { precision: 12, scale: 2 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 12, scale: 2 }).notNull(),
    reasonType: walletReasonEnum("reason_type").notNull(),
    referenceId: text("reference_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("wallet_transactions_wallet_idx").on(table.walletId, table.createdAt),
  ]
);

export const carts = pgTable(
  "carts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "cascade",
    }),
    sessionToken: varchar("session_token", { length: 128 }).unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("carts_customer_idx").on(table.customerId),
    index("carts_updated_at_idx").on(table.updatedAt),
  ]
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("cart_items_cart_variant_uidx").on(table.cartId, table.variantId),
    check("cart_items_qty_pos", sql`${table.quantity} > 0`),
  ]
);

export const wishlists = pgTable(
  "wishlists",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "cascade",
    }),
    sessionToken: varchar("session_token", { length: 128 }).unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("wishlists_customer_idx").on(table.customerId),
    index("wishlists_updated_at_idx").on(table.updatedAt),
  ]
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    wishlistId: uuid("wishlist_id")
      .notNull()
      .references(() => wishlists.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("wishlist_items_wishlist_product_uidx").on(
      table.wishlistId,
      table.productId
    ),
  ]
);
