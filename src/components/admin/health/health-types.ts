export interface CrashItem {
  id: string;
  fingerprint: string;
  surface: "storefront" | "admin";
  source: "frontend" | "api";
  severity: "fatal" | "error" | "warning";
  message: string;
  stack: string | null;
  path: string;
  browser: string | null;
  os: string | null;
  occurrenceCount: number;
  status: "open" | "resolved" | "ignored";
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface HealthSummaryPayload {
  overallStatus: "healthy" | "degraded" | "incident";
  surface: "all" | "storefront" | "admin";
  range: "24h" | "7d";
  activeVisitors: {
    total: number;
    bySurface: { admin: number; storefront: number };
    byDevice: { desktop: number; mobile: number; tablet: number };
    activePages: Array<{ path: string; surface: string; visitors: number }>;
  };
  performance: {
    samples: number;
    avgTtfbMs: number;
    avgFcpMs: number;
    avgLcpMs: number;
    avgDomLoadMs: number;
    p95DomLoadMs: number;
    avgCls: string;
    slowestPages: Array<{
      path: string;
      surface: string;
      samples: number;
      avgDomLoadMs: number;
      avgLcpMs: number;
      avgTtfbMs: number;
    }>;
  };
  crashes: {
    openCount: number;
    items: CrashItem[];
  };
  infrastructure: {
    dbConnected: boolean;
    dbLatencyMs: number;
    s3Configured: boolean;
    expiredStockLocks: number;
    nodeUptimeSec: number;
    memoryRssMb: number;
    storefrontPing: {
      configured: boolean;
      ok: boolean | null;
      statusCode: number | null;
      latencyMs: number | null;
      error: string | null;
    } | null;
  };
  settings: {
    storefrontUrl: string | null;
    retentionDays: number;
  };
}

export function formatDuration(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

export function vitalRating(
  metric: "ttfb" | "fcp" | "lcp" | "dom" | "cls",
  val: number
) {
  if (val === 0) return { label: "No data", variant: "secondary" as const };
  if (metric === "ttfb") {
    return val <= 800
      ? { label: "Good", variant: "success" as const }
      : val <= 1800
        ? { label: "Needs work", variant: "warning" as const }
        : { label: "Slow", variant: "danger" as const };
  }
  if (metric === "fcp") {
    return val <= 1800
      ? { label: "Good", variant: "success" as const }
      : val <= 3000
        ? { label: "Needs work", variant: "warning" as const }
        : { label: "Slow", variant: "danger" as const };
  }
  if (metric === "lcp" || metric === "dom") {
    return val <= 2500
      ? { label: "Good", variant: "success" as const }
      : val <= 4000
        ? { label: "Needs work", variant: "warning" as const }
        : { label: "Slow", variant: "danger" as const };
  }
  return val <= 0.1
    ? { label: "Good", variant: "success" as const }
    : val <= 0.25
      ? { label: "Needs work", variant: "warning" as const }
      : { label: "Poor", variant: "danger" as const };
}
