import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { and, count, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { getOrSetCache, invalidateCache } from "@/lib/ttl-cache";
import {
  crashReports,
  healthSettings,
  pagePerformanceLogs,
  sitePresence,
  stockReservations,
} from "@/db/schema";

export const surfaceSchema = z.enum(["storefront", "admin"]);
export type HealthSurface = z.infer<typeof surfaceSchema>;

export const heartbeatInputSchema = z.object({
  sessionId: z.string().trim().min(4).max(128),
  surface: surfaceSchema.default("storefront"),
  path: z.string().trim().min(1).max(300).default("/"),
  deviceType: z.enum(["mobile", "desktop", "tablet"]).optional(),
});

export const vitalsInputSchema = z.object({
  surface: surfaceSchema.default("storefront"),
  path: z.string().trim().min(1).max(300),
  ttfbMs: z.number().int().min(0).max(120000).nullable().optional(),
  fcpMs: z.number().int().min(0).max(120000).nullable().optional(),
  lcpMs: z.number().int().min(0).max(120000).nullable().optional(),
  domLoadMs: z.number().int().min(0).max(120000).nullable().optional(),
  cls: z.number().min(0).max(20).nullable().optional(),
  deviceType: z.enum(["mobile", "desktop", "tablet"]).optional(),
  connectionType: z.string().trim().max(40).nullable().optional(),
});

export const crashInputSchema = z.object({
  surface: surfaceSchema.default("storefront"),
  source: z.enum(["frontend", "api"]).default("frontend"),
  severity: z.enum(["fatal", "error", "warning"]).default("error"),
  message: z.string().trim().min(1).max(2000),
  stack: z.string().max(12000).nullable().optional(),
  path: z.string().trim().min(1).max(300).default("/"),
  browser: z.string().trim().max(80).nullable().optional(),
  os: z.string().trim().max(80).nullable().optional(),
});

export function inferDeviceType(userAgent: string | null): "mobile" | "desktop" | "tablet" {
  const ua = (userAgent ?? "").toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return "tablet";
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

export function inferBrowserAndOs(userAgent: string | null): {
  browser: string;
  os: string;
} {
  const ua = userAgent ?? "";
  let browser = "Unknown";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";

  let os = "Unknown";
  if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Linux")) os = "Linux";

  return { browser, os };
}

function buildCrashFingerprint(params: {
  surface: string;
  source: string;
  message: string;
  stack?: string | null;
}) {
  const topFrame =
    params.stack
      ?.split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0 && l !== params.message) ?? "";
  return crypto
    .createHash("sha256")
    .update(`${params.surface}|${params.source}|${params.message.slice(0, 240)}|${topFrame.slice(0, 200)}`)
    .digest("hex");
}

export async function recordPresenceHeartbeat(input: {
  sessionId: string;
  surface?: HealthSurface;
  path: string;
  deviceType?: "mobile" | "desktop" | "tablet";
  userAgent?: string | null;
}) {
  const now = new Date();
  const surface = input.surface ?? "storefront";
  const deviceType = input.deviceType ?? inferDeviceType(input.userAgent ?? null);
  const cleanUa = input.userAgent ? input.userAgent.slice(0, 300) : null;

  await db
    .insert(sitePresence)
    .values({
      sessionId: input.sessionId.slice(0, 128),
      surface,
      currentPath: input.path.slice(0, 300),
      deviceType,
      userAgent: cleanUa,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: sitePresence.sessionId,
      set: {
        surface,
        currentPath: input.path.slice(0, 300),
        deviceType,
        userAgent: cleanUa,
        lastSeenAt: now,
      },
    });
}

export async function recordPagePerformance(input: {
  surface?: HealthSurface;
  path: string;
  ttfbMs?: number | null;
  fcpMs?: number | null;
  lcpMs?: number | null;
  domLoadMs?: number | null;
  cls?: number | null;
  deviceType?: "mobile" | "desktop" | "tablet";
  connectionType?: string | null;
  userAgent?: string | null;
}) {
  const deviceType = input.deviceType ?? inferDeviceType(input.userAgent ?? null);
  await db.insert(pagePerformanceLogs).values({
    surface: input.surface ?? "storefront",
    path: input.path.slice(0, 300),
    ttfbMs: input.ttfbMs ?? null,
    fcpMs: input.fcpMs ?? null,
    lcpMs: input.lcpMs ?? null,
    domLoadMs: input.domLoadMs ?? null,
    cls: input.cls !== null && input.cls !== undefined ? input.cls.toFixed(4) : null,
    deviceType,
    connectionType: input.connectionType?.slice(0, 40) ?? null,
  });
}

export async function recordCrashReport(input: {
  surface?: HealthSurface;
  source?: "frontend" | "api";
  severity?: "fatal" | "error" | "warning";
  message: string;
  stack?: string | null;
  path?: string;
  browser?: string | null;
  os?: string | null;
  userAgent?: string | null;
}) {
  const surface = input.surface ?? "storefront";
  const source = input.source ?? "frontend";
  const severity = input.severity ?? "error";
  const uaInfo = inferBrowserAndOs(input.userAgent ?? null);
  const fingerprint = buildCrashFingerprint({
    surface,
    source,
    message: input.message,
    stack: input.stack,
  });
  const now = new Date();

  await db
    .insert(crashReports)
    .values({
      fingerprint,
      surface,
      source,
      severity,
      message: input.message.slice(0, 2000),
      stack: input.stack ? input.stack.slice(0, 12000) : null,
      path: (input.path ?? "/").slice(0, 300),
      browser: (input.browser ?? uaInfo.browser).slice(0, 80),
      os: (input.os ?? uaInfo.os).slice(0, 80),
      occurrenceCount: 1,
      status: "open",
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: crashReports.fingerprint,
      set: {
        occurrenceCount: sql`${crashReports.occurrenceCount} + 1`,
        lastSeenAt: now,
        status: "open",
        path: (input.path ?? "/").slice(0, 300),
        stack: input.stack ? input.stack.slice(0, 12000) : crashReports.stack,
      },
    });
}

export function recordServerCrashNonBlocking(err: unknown, path = "/api") {
  if (!(err instanceof Error)) return;
  const status =
    "status" in err && typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 500;
  if (status < 500) return;

  void recordCrashReport({
    surface: path.startsWith("/api/admin") ? "admin" : "storefront",
    source: "api",
    severity: "error",
    message: err.message || "Unhandled API Error",
    stack: err.stack ?? null,
    path,
    browser: "Node.js",
    os: process.platform,
  }).catch(() => {});
}

export async function getHealthSettings() {
  const [row] = await db
    .select()
    .from(healthSettings)
    .where(eq(healthSettings.id, 1))
    .limit(1);

  if (row) return row;

  const [created] = await db
    .insert(healthSettings)
    .values({ id: 1, storefrontUrl: null, retentionDays: 30 })
    .onConflictDoNothing()
    .returning();

  return (
    created ?? {
      id: 1,
      storefrontUrl: null,
      retentionDays: 30,
      updatedAt: new Date(),
    }
  );
}

export async function updateHealthSettings(input: {
  storefrontUrl?: string | null;
  retentionDays?: number;
}) {
  const current = await getHealthSettings();
  const nextUrl =
    input.storefrontUrl !== undefined
      ? input.storefrontUrl?.trim() || null
      : current.storefrontUrl;
  const nextRetention =
    input.retentionDays !== undefined
      ? input.retentionDays
      : current.retentionDays;

  const [updated] = await db
    .insert(healthSettings)
    .values({
      id: 1,
      storefrontUrl: nextUrl,
      retentionDays: nextRetention,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: healthSettings.id,
      set: {
        storefrontUrl: nextUrl,
        retentionDays: nextRetention,
        updatedAt: new Date(),
      },
    })
    .returning();

  return updated;
}

export async function pruneOldHealthLogs(retentionDaysOverride?: number) {
  const settings = await getHealthSettings();
  const days = retentionDaysOverride ?? settings.retentionDays;

  // Always prune stale presence older than 2 hours
  const presenceCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
  await db.delete(sitePresence).where(lt(sitePresence.lastSeenAt, presenceCutoff));

  let perfDeleted = 0;
  if (days > 0) {
    const perfCutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const deleted = await db
      .delete(pagePerformanceLogs)
      .where(lt(pagePerformanceLogs.createdAt, perfCutoff))
      .returning({ id: pagePerformanceLogs.id });
    perfDeleted = deleted.length;
  }

  return { retentionDays: days, deletedPerformanceLogs: perfDeleted };
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, "");
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const [a = 0, b = 0] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized === "::1" ||
      normalized === "::" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80")
    ) {
      return true;
    }
  }
  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are permitted");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    throw new Error("Blocked internal hostname");
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Blocked private or reserved IP address");
    }
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (resolved.length === 0 || resolved.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error("Blocked private or unresolvable target IP");
  }
  return parsed;
}

export async function pingStorefrontUrl(url: string | null) {
  if (!url) {
    return {
      configured: false as const,
      ok: null as boolean | null,
      statusCode: null as number | null,
      latencyMs: null as number | null,
      error: null as string | null,
    };
  }
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const safeUrl = await assertSafeExternalUrl(url);
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      signal: controller.signal,
      redirect: "manual",
      cache: "no-store",
    });
    return {
      configured: true as const,
      ok: res.status >= 200 && res.status < 400,
      statusCode: res.status,
      latencyMs: Date.now() - started,
      error: null,
    };
  } catch (err) {
    return {
      configured: true as const,
      ok: false,
      statusCode: null,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "Reachability check failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getSystemHealthSummary(options?: {
  surface?: "all" | HealthSurface;
  range?: "24h" | "7d";
  includeStorefrontPing?: boolean;
  forceFresh?: boolean;
}) {
  const surface = options?.surface ?? "all";
  const range = options?.range ?? "24h";
  const includePing = Boolean(options?.includeStorefrontPing);

  const loadSummary = async () => {
  const hours = range === "7d" ? 24 * 7 : 24;

  const activeCutoff = new Date(Date.now() - 90 * 1000);
  const perfCutoff = new Date(Date.now() - hours * 60 * 60 * 1000);

  const dbStart = Date.now();
  await db.execute(sql`SELECT 1`);
  const dbLatencyMs = Date.now() - dbStart;

  const presenceFilter =
    surface === "all"
      ? gte(sitePresence.lastSeenAt, activeCutoff)
      : and(
          gte(sitePresence.lastSeenAt, activeCutoff),
          eq(sitePresence.surface, surface)
        );

  const perfFilter =
    surface === "all"
      ? gte(pagePerformanceLogs.createdAt, perfCutoff)
      : and(
          gte(pagePerformanceLogs.createdAt, perfCutoff),
          eq(pagePerformanceLogs.surface, surface)
        );

  const crashFilter =
    surface === "all" ? undefined : eq(crashReports.surface, surface);

  const [
    settings,
    activeRows,
    perfAggRows,
    slowestPages,
    crashList,
    openCrashCountRows,
    expiredLockRows,
  ] = await Promise.all([
    getHealthSettings(),
    db
      .select({
        sessionId: sitePresence.sessionId,
        surface: sitePresence.surface,
        currentPath: sitePresence.currentPath,
        deviceType: sitePresence.deviceType,
        lastSeenAt: sitePresence.lastSeenAt,
      })
      .from(sitePresence)
      .where(presenceFilter)
      .orderBy(desc(sitePresence.lastSeenAt))
      .limit(200),
    db
      .select({
        samples: count(),
        avgTtfbMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.ttfbMs})), 0)`,
        avgFcpMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.fcpMs})), 0)`,
        avgLcpMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.lcpMs})), 0)`,
        avgDomLoadMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.domLoadMs})), 0)`,
        p95DomLoadMs: sql<number>`COALESCE(ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY ${pagePerformanceLogs.domLoadMs})), 0)`,
        avgCls: sql<string>`COALESCE(ROUND(AVG(${pagePerformanceLogs.cls}), 3)::text, '0.000')`,
      })
      .from(pagePerformanceLogs)
      .where(perfFilter),
    db
      .select({
        path: pagePerformanceLogs.path,
        surface: pagePerformanceLogs.surface,
        samples: count(),
        avgDomLoadMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.domLoadMs})), 0)`,
        avgLcpMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.lcpMs})), 0)`,
        avgTtfbMs: sql<number>`COALESCE(ROUND(AVG(${pagePerformanceLogs.ttfbMs})), 0)`,
      })
      .from(pagePerformanceLogs)
      .where(perfFilter)
      .groupBy(pagePerformanceLogs.path, pagePerformanceLogs.surface)
      .orderBy(desc(sql`COALESCE(AVG(${pagePerformanceLogs.domLoadMs}), 0)`))
      .limit(10),
    db
      .select()
      .from(crashReports)
      .where(crashFilter)
      .orderBy(desc(crashReports.lastSeenAt))
      .limit(50),
    db
      .select({ value: count() })
      .from(crashReports)
      .where(
        crashFilter
          ? and(crashFilter, eq(crashReports.status, "open"))
          : eq(crashReports.status, "open")
      ),
    db
      .select({ value: count() })
      .from(stockReservations)
      .where(
        and(
          eq(stockReservations.status, "active"),
          lt(stockReservations.expiresAt, new Date())
        )
      ),
  ]);

  const storefrontPing = options?.includeStorefrontPing
    ? await pingStorefrontUrl(settings.storefrontUrl)
    : null;

  const activeByPathMap = new Map<
    string,
    { path: string; surface: string; visitors: number }
  >();
  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };
  const surfaceCounts = { admin: 0, storefront: 0 };

  for (const row of activeRows) {
    if (row.deviceType === "mobile") deviceCounts.mobile += 1;
    else if (row.deviceType === "tablet") deviceCounts.tablet += 1;
    else deviceCounts.desktop += 1;

    if (row.surface === "admin") surfaceCounts.admin += 1;
    else surfaceCounts.storefront += 1;

    const key = `${row.surface}:${row.currentPath}`;
    const existing = activeByPathMap.get(key);
    if (existing) {
      existing.visitors += 1;
    } else {
      activeByPathMap.set(key, {
        path: row.currentPath,
        surface: row.surface,
        visitors: 1,
      });
    }
  }

  const activePages = Array.from(activeByPathMap.values())
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 12);

  const openCrashes = Number(openCrashCountRows[0]?.value ?? 0);
  const perf = perfAggRows[0] ?? {
    samples: 0,
    avgTtfbMs: 0,
    avgFcpMs: 0,
    avgLcpMs: 0,
    avgDomLoadMs: 0,
    p95DomLoadMs: 0,
    avgCls: "0.000",
  };

  const mem = process.memoryUsage();
  const s3Configured = Boolean(
    process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID
  );

  let overallStatus: "healthy" | "degraded" | "incident" = "healthy";
  if (
    dbLatencyMs > 500 ||
    openCrashes >= 5 ||
    (storefrontPing?.configured && storefrontPing.ok === false)
  ) {
    overallStatus = "incident";
  } else if (
    openCrashes > 0 ||
    dbLatencyMs > 150 ||
    Number(perf.avgDomLoadMs) > 3000
  ) {
    overallStatus = "degraded";
  }

  return {
    overallStatus,
    surface,
    range,
    activeVisitors: {
      total: activeRows.length,
      bySurface: surfaceCounts,
      byDevice: deviceCounts,
      activePages,
    },
    performance: {
      samples: Number(perf.samples ?? 0),
      avgTtfbMs: Number(perf.avgTtfbMs ?? 0),
      avgFcpMs: Number(perf.avgFcpMs ?? 0),
      avgLcpMs: Number(perf.avgLcpMs ?? 0),
      avgDomLoadMs: Number(perf.avgDomLoadMs ?? 0),
      p95DomLoadMs: Number(perf.p95DomLoadMs ?? 0),
      avgCls: perf.avgCls ?? "0.000",
      slowestPages: slowestPages.map((p) => ({
        path: p.path,
        surface: p.surface,
        samples: Number(p.samples),
        avgDomLoadMs: Number(p.avgDomLoadMs),
        avgLcpMs: Number(p.avgLcpMs),
        avgTtfbMs: Number(p.avgTtfbMs),
      })),
    },
    crashes: {
      openCount: openCrashes,
      items: crashList,
    },
    infrastructure: {
      dbConnected: true,
      dbLatencyMs,
      s3Configured,
      expiredStockLocks: Number(expiredLockRows[0]?.value ?? 0),
      nodeUptimeSec: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      storefrontPing,
    },
    settings: {
      storefrontUrl: settings.storefrontUrl,
      retentionDays: settings.retentionDays,
    },
  };
  };

  if (includePing) {
    return loadSummary();
  }

  return getOrSetCache(
    `health:summary:${surface}:${range}`,
    15_000,
    loadSummary,
    { forceFresh: options?.forceFresh }
  );
}

export async function updateCrashStatus(
  id: string,
  status: "open" | "resolved" | "ignored"
) {
  const [updated] = await db
    .update(crashReports)
    .set({ status })
    .where(eq(crashReports.id, id))
    .returning();
  invalidateCache("health:summary:");
  return updated ?? null;
}
