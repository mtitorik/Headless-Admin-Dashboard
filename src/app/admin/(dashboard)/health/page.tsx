"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Gauge,
  Globe,
  HardDrive,
  Laptop,
  RefreshCw,
  Server,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { useToast } from "@/components/admin/toast";

interface CrashItem {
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

interface HealthSummaryPayload {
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

function formatDuration(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

function vitalRating(metric: "ttfb" | "fcp" | "lcp" | "dom" | "cls", val: number) {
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

export default function AdminHealthPage() {
  const toast = useToast();
  const [tab, setTab] = React.useState<"live" | "crashes" | "system">("live");
  const [surface, setSurface] = React.useState<"all" | "storefront" | "admin">("all");
  const [range, setRange] = React.useState<"24h" | "7d">("24h");
  const [crashFilter, setCrashFilter] = React.useState<"all" | "open" | "resolved" | "ignored">("open");
  const [autoRefresh, setAutoRefresh] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [data, setData] = React.useState<HealthSummaryPayload | null>(null);
  const [selectedCrash, setSelectedCrash] = React.useState<CrashItem | null>(null);

  // Settings form state
  const [storefrontUrl, setStorefrontUrl] = React.useState("");
  const [retentionDays, setRetentionDays] = React.useState("30");
  const [savingSettings, setSavingSettings] = React.useState(false);
  const [pruning, setPruning] = React.useState(false);
  const [copiedSnippet, setCopiedSnippet] = React.useState(false);

  const load = React.useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await adminFetch<HealthSummaryPayload>(
          `/api/admin/health?surface=${surface}&range=${range}&ping=1`
        );
        setData(res);
        setStorefrontUrl(res.settings.storefrontUrl ?? "");
        setRetentionDays(String(res.settings.retentionDays));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load site health");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [surface, range, toast]
  );

  React.useEffect(() => {
    void load(false);
  }, [load]);

  React.useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load(false);
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, load]);

  async function updateCrash(id: string, status: "open" | "resolved" | "ignored") {
    try {
      await adminFetch("/api/admin/health", {
        method: "PATCH",
        body: JSON.stringify({ action: "crash_status", id, status }),
      });
      toast.success(`Crash marked ${status}.`);
      setSelectedCrash((prev) => (prev?.id === id ? { ...prev, status } : prev));
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update crash");
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminFetch("/api/admin/health", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update_settings",
          storefrontUrl: storefrontUrl.trim() || null,
          retentionDays: Number(retentionDays),
        }),
      });
      toast.success("Health settings saved.");
      await load(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  }

  async function pruneNow() {
    setPruning(true);
    try {
      const res = await adminFetch<{ deletedPerformanceLogs: number }>(
        "/api/admin/health",
        {
          method: "PATCH",
          body: JSON.stringify({ action: "prune_logs" }),
        }
      );
      toast.success(
        `Cleaned up ${res.deletedPerformanceLogs} old performance log(s).`
      );
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cleanup failed");
    } finally {
      setPruning(false);
    }
  }

  async function sendTestCrash() {
    try {
      await adminFetch("/api/admin/health/beacon", {
        method: "POST",
        body: JSON.stringify({
          kind: "crash",
          payload: {
            surface: "admin",
            source: "frontend",
            severity: "warning",
            message: "Test diagnostic crash triggered from Site Health",
            stack: "Error: Test diagnostic crash\n    at AdminHealthPage (/admin/health:1:1)",
            path: "/admin/health",
          },
        }),
      });
      toast.info("Test crash recorded.");
      setTab("crashes");
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test failed");
    }
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-api-domain.com";

  const storefrontSnippet = `<script>
(function () {
  var API = "${origin}/api/v1/telemetry";
  var KEY = "YOUR_PUBLISHABLE_API_KEY";
  var sid = sessionStorage.getItem("sf_sid") || ("sf_" + Math.random().toString(36).slice(2));
  sessionStorage.setItem("sf_sid", sid);

  function send(ep, data) {
    fetch(API + ep, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": KEY },
      body: JSON.stringify(data),
      keepalive: true
    }).catch(function () {});
  }

  function ping() {
    if (document.visibilityState !== "hidden") {
      send("/heartbeat", { sessionId: sid, surface: "storefront", path: location.pathname });
    }
  }
  ping();
  setInterval(ping, 30000);

  window.addEventListener("load", function () {
    setTimeout(function () {
      var nav = performance.getEntriesByType("navigation")[0];
      if (nav) {
        send("/vitals", {
          surface: "storefront",
          path: location.pathname,
          ttfbMs: Math.round(nav.responseStart - nav.requestStart),
          domLoadMs: Math.round(nav.domContentLoadedEventEnd - nav.startTime)
        });
      }
    }, 1500);
  });

  window.addEventListener("error", function (e) {
    send("/crashes", {
      surface: "storefront",
      source: "frontend",
      severity: "error",
      message: e.message || "Script error",
      stack: e.error && e.error.stack ? e.error.stack : null,
      path: location.pathname
    });
  });
})();
</script>`;

  const filteredCrashes = React.useMemo(() => {
    const list = data?.crashes.items ?? [];
    if (crashFilter === "all") return list;
    return list.filter((c) => c.status === crashFilter);
  }, [data, crashFilter]);

  const statusBadge =
    data?.overallStatus === "incident"
      ? { label: "Incident Detected", variant: "danger" as const, dot: "bg-rose-500" }
      : data?.overallStatus === "degraded"
        ? { label: "Degraded Performance", variant: "warning" as const, dot: "bg-amber-500" }
        : { label: "All Systems Operational", variant: "success" as const, dot: "bg-emerald-500" };

  return (
    <div className="space-y-5">
      {/* Top Status & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant={statusBadge.variant} className="gap-1.5 px-3 py-1 text-xs">
            <span className={`size-2 rounded-full ${statusBadge.dot} animate-pulse`} />
            {statusBadge.label}
          </Badge>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              autoRefresh
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            <Zap className="size-3" />
            {autoRefresh ? "Live 15s" : "Paused"}
          </button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void load(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Run Health Check
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            layoutId="health-surface"
            value={surface}
            onChange={setSurface}
            items={[
              { value: "all", label: "All" },
              { value: "storefront", label: "Storefront" },
              { value: "admin", label: "Admin" },
            ]}
          />
          <SegmentedTabs
            layoutId="health-range"
            value={range}
            onChange={setRange}
            items={[
              { value: "24h", label: "24h" },
              { value: "7d", label: "7d" },
            ]}
          />
        </div>
      </div>

      {/* KPI Bento Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiBentoCard
          label="Active Visitors Now"
          value={loading ? "—" : data?.activeVisitors.total ?? 0}
          icon={Users}
          highlight={(data?.activeVisitors.total ?? 0) > 0}
          delta={
            data
              ? `${data.activeVisitors.bySurface.storefront} store · ${data.activeVisitors.bySurface.admin} admin`
              : undefined
          }
          deltaTone="positive"
          subtext="Heartbeat within last 90 seconds"
        />
        <KpiBentoCard
          label="Avg Page Load (DOM)"
          value={
            loading || !data?.performance.avgDomLoadMs
              ? "—"
              : `${data.performance.avgDomLoadMs} ms`
          }
          icon={Gauge}
          delta={
            data?.performance.avgLcpMs
              ? `LCP ${data.performance.avgLcpMs} ms`
              : undefined
          }
          deltaTone={
            (data?.performance.avgDomLoadMs ?? 0) > 3000 ? "warning" : "neutral"
          }
          subtext={`${data?.performance.samples ?? 0} samples (${range})`}
        />
        <KpiBentoCard
          label="Database Latency"
          value={loading ? "—" : `${data?.infrastructure.dbLatencyMs ?? 0} ms`}
          icon={Database}
          delta={
            data?.infrastructure.storefrontPing?.configured
              ? data.infrastructure.storefrontPing.ok
                ? `Site ${data.infrastructure.storefrontPing.latencyMs} ms`
                : "Site unreachable"
              : "DB connected"
          }
          deltaTone={
            data?.infrastructure.storefrontPing?.configured &&
            !data.infrastructure.storefrontPing.ok
              ? "negative"
              : "positive"
          }
          subtext={`Node uptime ${formatDuration(data?.infrastructure.nodeUptimeSec ?? 0)}`}
        />
        <KpiBentoCard
          label="Open Crash Reports"
          value={loading ? "—" : data?.crashes.openCount ?? 0}
          icon={ShieldAlert}
          delta={(data?.crashes.openCount ?? 0) === 0 ? "Clean" : "Needs attention"}
          deltaTone={(data?.crashes.openCount ?? 0) === 0 ? "positive" : "negative"}
          subtext="Grouped frontend & API 5xx errors"
        />
      </div>

      {/* Main Section Tabs */}
      <SegmentedTabs
        layoutId="health-main-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { value: "live", label: "Live & Load Time" },
          {
            value: "crashes",
            label: "Crash Reports",
            count: data?.crashes.openCount ?? 0,
          },
          { value: "system", label: "System, Retention & Setup" },
        ]}
      />

      {tab === "live" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Active Visitors by Page & Device */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Activity className="size-4 text-emerald-500" />
                  Live Active Pages
                </span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {data?.activeVisitors.total ?? 0} online
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
                  <Laptop className="mx-auto mb-1 size-4 text-muted-foreground" />
                  <p className="font-mono text-sm font-semibold tabular-nums">
                    {data?.activeVisitors.byDevice.desktop ?? 0}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Desktop</p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
                  <Smartphone className="mx-auto mb-1 size-4 text-muted-foreground" />
                  <p className="font-mono text-sm font-semibold tabular-nums">
                    {data?.activeVisitors.byDevice.mobile ?? 0}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Mobile</p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
                  <Tablet className="mx-auto mb-1 size-4 text-muted-foreground" />
                  <p className="font-mono text-sm font-semibold tabular-nums">
                    {data?.activeVisitors.byDevice.tablet ?? 0}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Tablet</p>
                </div>
              </div>

              {(data?.activeVisitors.activePages.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No active sessions in the last 90 seconds.
                </p>
              ) : (
                <div className="divide-y divide-border/70 rounded-xl border border-border">
                  {data?.activeVisitors.activePages.map((p) => (
                    <div
                      key={`${p.surface}-${p.path}`}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant="secondary" className="text-[10px]">
                          {p.surface}
                        </Badge>
                        <span className="truncate font-mono text-foreground">
                          {p.path}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {p.visitors}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Web Vitals & Slowest Routes */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="size-4" />
                Web Vitals &amp; Load Time ({range})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  {
                    label: "TTFB",
                    val: data?.performance.avgTtfbMs ?? 0,
                    unit: "ms",
                    rating: vitalRating("ttfb", data?.performance.avgTtfbMs ?? 0),
                  },
                  {
                    label: "FCP",
                    val: data?.performance.avgFcpMs ?? 0,
                    unit: "ms",
                    rating: vitalRating("fcp", data?.performance.avgFcpMs ?? 0),
                  },
                  {
                    label: "LCP",
                    val: data?.performance.avgLcpMs ?? 0,
                    unit: "ms",
                    rating: vitalRating("lcp", data?.performance.avgLcpMs ?? 0),
                  },
                  {
                    label: "DOM Load",
                    val: data?.performance.avgDomLoadMs ?? 0,
                    unit: "ms",
                    rating: vitalRating("dom", data?.performance.avgDomLoadMs ?? 0),
                  },
                  {
                    label: "CLS",
                    val: Number(data?.performance.avgCls ?? 0),
                    unit: "",
                    rating: vitalRating("cls", Number(data?.performance.avgCls ?? 0)),
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-border bg-secondary/35 p-3"
                  >
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {m.label}
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
                      {m.val > 0 ? `${m.val}${m.unit ? ` ${m.unit}` : ""}` : "—"}
                    </p>
                    <Badge variant={m.rating.variant} className="mt-1.5 text-[10px]">
                      {m.rating.label}
                    </Badge>
                  </div>
                ))}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-foreground">
                  Slowest Routes (by Avg DOM Load)
                </p>
                {(data?.performance.slowestPages.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-border py-6 text-center text-xs text-muted-foreground">
                    Page speed telemetry will appear as pages are loaded.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-secondary/50 text-[11px] text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-medium">Route</th>
                          <th className="px-3 py-2 font-medium">Surface</th>
                          <th className="px-3 py-2 font-medium">Samples</th>
                          <th className="px-3 py-2 font-medium">TTFB</th>
                          <th className="px-3 py-2 font-medium">LCP</th>
                          <th className="px-3 py-2 font-medium">DOM Load</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {data?.performance.slowestPages.map((p) => (
                          <tr key={`${p.surface}-${p.path}`} className="admin-row-hover">
                            <td className="px-3 py-2 font-mono text-foreground">
                              {p.path}
                            </td>
                            <td className="px-3 py-2">
                              <Badge variant="secondary" className="text-[10px]">
                                {p.surface}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-muted-foreground">
                              {p.samples}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums">
                              {p.avgTtfbMs} ms
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums">
                              {p.avgLcpMs ? `${p.avgLcpMs} ms` : "—"}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold tabular-nums">
                              {p.avgDomLoadMs} ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "crashes" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              Crash &amp; Error Reports
            </CardTitle>
            <div className="flex items-center gap-2">
              <SegmentedTabs
                layoutId="crash-status-filter"
                value={crashFilter}
                onChange={setCrashFilter}
                items={[
                  { value: "open", label: "Open" },
                  { value: "resolved", label: "Resolved" },
                  { value: "ignored", label: "Ignored" },
                  { value: "all", label: "All" },
                ]}
              />
              <Button type="button" size="sm" variant="outline" onClick={() => void sendTestCrash()}>
                Send Test Crash
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {filteredCrashes.length === 0 ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto size-8 text-emerald-500" />
                <p className="mt-2 text-sm font-medium text-foreground">
                  No {crashFilter === "all" ? "" : crashFilter} crash reports
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Client JS errors, unhandled rejections, and API 5xx failures appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70 rounded-xl border border-border">
                {filteredCrashes.map((c) => (
                  <div
                    key={c.id}
                    className="admin-row-hover flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCrash(c)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            c.status === "open"
                              ? "danger"
                              : c.status === "resolved"
                                ? "success"
                                : "secondary"
                          }
                        >
                          {c.status}
                        </Badge>
                        <Badge variant="secondary">{c.surface}</Badge>
                        <Badge variant="secondary">{c.source}</Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {c.path}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-medium text-foreground">
                        {c.message}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {c.occurrenceCount}x · {c.browser ?? "Unknown"} / {c.os ?? "Unknown"} · Last seen{" "}
                        {new Date(c.lastSeenAt).toLocaleString()}
                      </p>
                    </button>

                    <div className="flex items-center gap-1.5">
                      {c.status !== "resolved" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void updateCrash(c.id, "resolved")}
                        >
                          Resolve
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void updateCrash(c.id, "open")}
                        >
                          Reopen
                        </Button>
                      )}
                      {c.status !== "ignored" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void updateCrash(c.id, "ignored")}
                        >
                          Ignore
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "system" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Infrastructure Checks */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="size-4" />
                Infrastructure Checks
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="flex items-center gap-2 font-medium">
                  <Database className="size-4 text-emerald-500" />
                  PostgreSQL Database
                </span>
                <Badge variant="success">{data?.infrastructure.dbLatencyMs ?? 0} ms</Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="flex items-center gap-2 font-medium">
                  <Globe className="size-4 text-muted-foreground" />
                  Storefront Ping
                </span>
                {data?.infrastructure.storefrontPing?.configured ? (
                  <Badge
                    variant={
                      data.infrastructure.storefrontPing.ok ? "success" : "danger"
                    }
                  >
                    {data.infrastructure.storefrontPing.ok
                      ? `HTTP ${data.infrastructure.storefrontPing.statusCode} · ${data.infrastructure.storefrontPing.latencyMs} ms`
                      : data.infrastructure.storefrontPing.error ?? "Failed"}
                  </Badge>
                ) : (
                  <Badge variant="secondary">Not configured</Badge>
                )}
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="flex items-center gap-2 font-medium">
                  <HardDrive className="size-4 text-muted-foreground" />
                  S3 Media Bucket
                </span>
                <Badge variant={data?.infrastructure.s3Configured ? "success" : "secondary"}>
                  {data?.infrastructure.s3Configured ? "Configured" : "Local / Unset"}
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="flex items-center gap-2 font-medium">
                  <Server className="size-4 text-muted-foreground" />
                  Node Memory (RSS)
                </span>
                <Badge variant="secondary">
                  {data?.infrastructure.memoryRssMb ?? 0} MB
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="flex items-center gap-2 font-medium">
                  <Clock className="size-4 text-muted-foreground" />
                  Expired Stock Locks
                </span>
                <Badge
                  variant={
                    (data?.infrastructure.expiredStockLocks ?? 0) > 0
                      ? "warning"
                      : "success"
                  }
                >
                  {data?.infrastructure.expiredStockLocks ?? 0} pending
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Manual Retention & Storefront URL */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Manual Retention &amp; Storefront Telemetry Setup</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={(e) => void saveSettings(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Storefront URL (for synthetic ping)
                    </label>
                    <Input
                      type="url"
                      placeholder="https://yourstore.com"
                      value={storefrontUrl}
                      onChange={(e) => setStorefrontUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Performance Log Retention
                    </label>
                    <Select
                      value={retentionDays}
                      onChange={(e) => setRetentionDays(e.target.value)}
                    >
                      <option value="7">7 days</option>
                      <option value="14">14 days</option>
                      <option value="30">30 days (Recommended)</option>
                      <option value="90">90 days</option>
                      <option value="0">Keep forever (manual cleanup only)</option>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" disabled={savingSettings}>
                    {savingSettings ? "Saving..." : "Save Health Settings"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pruning}
                    onClick={() => void pruneNow()}
                  >
                    <Trash2 className="size-3.5" />
                    {pruning ? "Cleaning..." : "Prune Old Logs Now"}
                  </Button>
                </div>
              </form>

              <div className="border-t border-border pt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      External Storefront Tracking Snippet
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Admin Dashboard tracking is already built-in. Paste this into your customer storefront to track storefront visitors, load time, and crashes.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard?.writeText(storefrontSnippet);
                      setCopiedSnippet(true);
                      window.setTimeout(() => setCopiedSnippet(false), 1500);
                      toast.success("Snippet copied.");
                    }}
                  >
                    {copiedSnippet ? (
                      <CheckCircle2 className="size-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    Copy Snippet
                  </Button>
                </div>
                <pre className="max-h-52 overflow-auto rounded-xl border border-border bg-secondary/50 p-3 font-mono text-[11px] leading-relaxed text-foreground">
                  {storefrontSnippet}
                </pre>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Crash Stack Trace Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedCrash)}
        onClose={() => setSelectedCrash(null)}
        title="Crash Report Details"
        subtitle={selectedCrash ? `${selectedCrash.surface} · ${selectedCrash.path}` : undefined}
        size="md"
      >
        {selectedCrash ? (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  selectedCrash.status === "open"
                    ? "danger"
                    : selectedCrash.status === "resolved"
                      ? "success"
                      : "secondary"
                }
              >
                {selectedCrash.status}
              </Badge>
              <Badge variant="secondary">{selectedCrash.surface}</Badge>
              <Badge variant="secondary">{selectedCrash.source}</Badge>
              <span className="font-mono text-muted-foreground">
                {selectedCrash.occurrenceCount} occurrences
              </span>
            </div>

            <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Error Message
              </p>
              <p className="mt-1 font-medium text-foreground">{selectedCrash.message}</p>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Stack Trace
              </p>
              <pre className="max-h-80 overflow-auto rounded-xl border border-border bg-secondary/50 p-3.5 font-mono text-[11px] leading-relaxed text-foreground">
                {selectedCrash.stack || "No stack trace captured."}
              </pre>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {selectedCrash.status !== "resolved" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void updateCrash(selectedCrash.id, "resolved")}
                >
                  Mark Resolved
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void updateCrash(selectedCrash.id, "open")}
                >
                  Reopen
                </Button>
              )}
              {selectedCrash.status !== "ignored" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void updateCrash(selectedCrash.id, "ignored")}
                >
                  Ignore
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SlideOverDrawer>
    </div>
  );
}
