import {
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

export const sitePresence = pgTable(
  "site_presence",
  {
    sessionId: varchar("session_id", { length: 128 }).primaryKey(),
    surface: varchar("surface", { length: 20 }).notNull().default("storefront"),
    currentPath: varchar("current_path", { length: 300 }).notNull().default("/"),
    deviceType: varchar("device_type", { length: 20 }).notNull().default("desktop"),
    userAgent: varchar("user_agent", { length: 300 }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("site_presence_last_seen_idx").on(table.lastSeenAt),
    index("site_presence_surface_seen_idx").on(table.surface, table.lastSeenAt),
  ]
);

export const pagePerformanceLogs = pgTable(
  "page_performance_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    surface: varchar("surface", { length: 20 }).notNull().default("storefront"),
    path: varchar("path", { length: 300 }).notNull(),
    ttfbMs: integer("ttfb_ms"),
    fcpMs: integer("fcp_ms"),
    lcpMs: integer("lcp_ms"),
    domLoadMs: integer("dom_load_ms"),
    cls: numeric("cls", { precision: 6, scale: 4 }),
    deviceType: varchar("device_type", { length: 20 }).notNull().default("desktop"),
    connectionType: varchar("connection_type", { length: 40 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("page_perf_created_idx").on(table.createdAt),
    index("page_perf_surface_created_idx").on(table.surface, table.createdAt),
  ]
);

export const crashReports = pgTable(
  "crash_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fingerprint: varchar("fingerprint", { length: 64 }).notNull(),
    surface: varchar("surface", { length: 20 }).notNull().default("storefront"),
    source: varchar("source", { length: 20 }).notNull().default("frontend"),
    severity: varchar("severity", { length: 20 }).notNull().default("error"),
    message: text("message").notNull(),
    stack: text("stack"),
    path: varchar("path", { length: 300 }).notNull().default("/"),
    browser: varchar("browser", { length: 80 }),
    os: varchar("os", { length: 80 }),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("crash_reports_fingerprint_uidx").on(table.fingerprint),
    index("crash_reports_status_seen_idx").on(table.status, table.lastSeenAt),
    index("crash_reports_surface_idx").on(table.surface, table.lastSeenAt),
  ]
);

export const healthSettings = pgTable("health_settings", {
  id: integer("id").primaryKey().default(1),
  storefrontUrl: varchar("storefront_url", { length: 500 }),
  retentionDays: integer("retention_days").notNull().default(30),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
