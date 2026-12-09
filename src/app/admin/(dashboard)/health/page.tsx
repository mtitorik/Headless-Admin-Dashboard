"use client";

import * as React from "react";
import {
  Database,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Users,
  Zap,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { BentoGrid } from "@/components/admin/bento-grid";
import { CrashReportsBox } from "@/components/admin/health/crash-reports-box";
import {
  type CrashItem,
  formatDuration,
  type HealthSummaryPayload,
} from "@/components/admin/health/health-types";
import { InfrastructureChecksBox } from "@/components/admin/health/infrastructure-checks-box";
import { LiveVisitorsBox } from "@/components/admin/health/live-visitors-box";
import { RetentionSetupBox } from "@/components/admin/health/retention-setup-box";
import { WebVitalsBox } from "@/components/admin/health/web-vitals-box";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { useToast } from "@/components/admin/toast";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AdminHealthPage() {
  const toast = useToast();
  const [tab, setTab] = React.useState<"live" | "crashes" | "system">("live");
  const [surface, setSurface] = React.useState<"all" | "storefront" | "admin">("all");
  const [range, setRange] = React.useState<"24h" | "7d">("24h");
  const [crashFilter, setCrashFilter] = React.useState<
    "all" | "open" | "resolved" | "ignored"
  >("open");
  const [autoRefresh, setAutoRefresh] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [data, setData] = React.useState<HealthSummaryPayload | null>(null);
  const [selectedCrash, setSelectedCrash] = React.useState<CrashItem | null>(null);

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
      if (document.visibilityState === "visible") void load(false);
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
            stack:
              "Error: Test diagnostic crash\n    at AdminHealthPage (/admin/health:1:1)",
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
    typeof window !== "undefined"
      ? window.location.origin
      : "https://your-api-domain.com";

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
        ? {
            label: "Degraded Performance",
            variant: "warning" as const,
            dot: "bg-amber-500",
          }
        : {
            label: "All Systems Operational",
            variant: "success" as const,
            dot: "bg-emerald-500",
          };

  return (
    <div className="space-y-5">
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

      <BentoGrid>
        <div className="col-span-1 md:col-span-3 xl:col-span-3">
          <KpiBentoCard
            label="Active Visitors Now"
            value={loading ? "—" : data?.activeVisitors.total ?? 0}
            icon={Users}
            delta={
              data
                ? `${data.activeVisitors.bySurface.storefront} store · ${data.activeVisitors.bySurface.admin} admin`
                : undefined
            }
            deltaTone="positive"
            subtext="Heartbeat within last 90 seconds"
          />
        </div>
        <div className="col-span-1 md:col-span-3 xl:col-span-3">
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
        </div>
        <div className="col-span-1 md:col-span-3 xl:col-span-3">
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
        </div>
        <div className="col-span-1 md:col-span-3 xl:col-span-3">
          <KpiBentoCard
            label="Open Crash Reports"
            value={loading ? "—" : data?.crashes.openCount ?? 0}
            icon={ShieldAlert}
            delta={(data?.crashes.openCount ?? 0) === 0 ? "Clean" : "Needs attention"}
            deltaTone={(data?.crashes.openCount ?? 0) === 0 ? "positive" : "negative"}
            subtext="Grouped frontend & API 5xx errors"
          />
        </div>
      </BentoGrid>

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
        <BentoGrid>
          <LiveVisitorsBox activeVisitors={data?.activeVisitors} />
          <WebVitalsBox range={range} performance={data?.performance} />
        </BentoGrid>
      ) : null}

      {tab === "crashes" ? (
        <BentoGrid>
          <CrashReportsBox
            crashes={filteredCrashes}
            crashFilter={crashFilter}
            onFilterChange={setCrashFilter}
            onSelectCrash={setSelectedCrash}
            onUpdateStatus={(id, status) => void updateCrash(id, status)}
            onSendTestCrash={() => void sendTestCrash()}
          />
        </BentoGrid>
      ) : null}

      {tab === "system" ? (
        <BentoGrid>
          <InfrastructureChecksBox infrastructure={data?.infrastructure} />
          <RetentionSetupBox
            storefrontUrl={storefrontUrl}
            onStorefrontUrlChange={setStorefrontUrl}
            retentionDays={retentionDays}
            onRetentionDaysChange={setRetentionDays}
            savingSettings={savingSettings}
            onSaveSettings={(e) => void saveSettings(e)}
            pruning={pruning}
            onPruneNow={() => void pruneNow()}
            storefrontSnippet={storefrontSnippet}
            copiedSnippet={copiedSnippet}
            onCopySnippet={() => {
              void navigator.clipboard?.writeText(storefrontSnippet);
              setCopiedSnippet(true);
              window.setTimeout(() => setCopiedSnippet(false), 1500);
              toast.success("Snippet copied.");
            }}
          />
        </BentoGrid>
      ) : null}

      <SlideOverDrawer
        open={Boolean(selectedCrash)}
        onClose={() => setSelectedCrash(null)}
        title="Crash Report Details"
        subtitle={
          selectedCrash
            ? `${selectedCrash.surface} · ${selectedCrash.path}`
            : undefined
        }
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
              <p className="mt-1 font-medium text-foreground">
                {selectedCrash.message}
              </p>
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
