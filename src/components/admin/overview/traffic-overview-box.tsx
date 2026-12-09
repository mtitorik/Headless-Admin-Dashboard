"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Globe,
  Laptop,
  Smartphone,
  Tablet,
} from "lucide-react";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import type {
  OverviewHealthSnapshot,
  TrafficSummaryData,
} from "./overview-types";

function formatSourceLabel(raw: string): string {
  if (!raw || raw === "direct") return "Direct";
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const SOURCE_DOT_COLORS = [
  "bg-sky-500",
  "bg-violet-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
];

export function TrafficOverviewBox({
  trafficSummary,
  healthSnap,
}: {
  trafficSummary?: TrafficSummaryData;
  healthSnap?: OverviewHealthSnapshot | null;
}) {
  const [tab, setTab] = React.useState<"summary" | "sources" | "devices">(
    "summary"
  );

  const uniqueVisitors = trafficSummary?.uniqueVisitors ?? 0;
  const loggedIn = trafficSummary?.loggedInVisitors ?? 0;
  const guests = trafficSummary?.guestVisitors ?? 0;
  const audienceTotal = Math.max(1, loggedIn + guests);
  const loggedInPct = Math.round((loggedIn / audienceTotal) * 100);
  const guestPct = Math.round((guests / audienceTotal) * 100);

  const sources = trafficSummary?.sources ?? [];
  const totalSourceVisitors = Math.max(
    1,
    sources.reduce((sum, s) => sum + s.visitors, 0)
  );

  const devices = trafficSummary?.devices ?? {
    desktop: 0,
    mobile: 0,
    tablet: 0,
  };
  const totalDeviceVisits = Math.max(
    1,
    devices.desktop + devices.mobile + devices.tablet
  );
  const desktopPct = Math.round((devices.desktop / totalDeviceVisits) * 100);
  const mobilePct = Math.round((devices.mobile / totalDeviceVisits) * 100);
  const tabletPct = Math.round((devices.tablet / totalDeviceVisits) * 100);

  const liveTotal =
    healthSnap?.activeVisitors.total ?? trafficSummary?.liveNow.total ?? 0;
  const liveStore =
    healthSnap?.activeVisitors.bySurface.storefront ??
    trafficSummary?.liveNow.storefront ??
    0;
  const liveAdmin =
    healthSnap?.activeVisitors.bySurface.admin ??
    trafficSummary?.liveNow.admin ??
    0;
  const activePages = trafficSummary?.activePages ?? [];

  const statusDotClass =
    healthSnap?.overallStatus === "incident"
      ? "bg-rose-500"
      : healthSnap?.overallStatus === "degraded"
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <section className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-[clamp(12px,2.5cqw,18px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      {/* Row 1: Title + Live Status + View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Globe className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <h2 className="truncate text-sm font-semibold text-foreground">
            Traffic &amp; Live Health
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-foreground">
            <span className={`size-1.5 rounded-full ${statusDotClass}`} />
            {liveTotal} online
            {healthSnap ? ` · DB ${healthSnap.infrastructure.dbLatencyMs}ms` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            layoutId="overview-traffic-tab"
            value={tab}
            onChange={setTab}
            items={[
              { value: "summary", label: "Summary" },
              { value: "sources", label: "Sources" },
              { value: "devices", label: "Devices & Live" },
            ]}
          />
          <Link
            href="/admin/health"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Health <ArrowRight className="size-3" />
          </Link>
        </div>
      </div>

      {/* Row 2: Flat Tab Content (Zero Nested Card Stacks) */}
      {tab === "summary" ? (
        <div className="space-y-2.5 text-xs tabular-nums">
          {/* Unified Horizontal Metrics Rail */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-border/60 py-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-lg font-semibold text-foreground">
                {uniqueVisitors.toLocaleString()}
              </span>
              <span className="text-[11px] text-muted-foreground">
                visitors ({(trafficSummary?.totalEvents ?? 0).toLocaleString()} ev)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                <div
                  style={{ width: `${loggedInPct}%` }}
                  className="h-full bg-emerald-500"
                />
                <div
                  style={{ width: `${guestPct}%` }}
                  className="h-full bg-sky-500"
                />
              </div>
              <span className="text-[11px] text-muted-foreground">
                <strong className="font-mono text-foreground">
                  {loggedInPct}%
                </strong>{" "}
                logged-in ·{" "}
                <strong className="font-mono text-foreground">
                  {guestPct}%
                </strong>{" "}
                guest
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Laptop className="size-3.5 text-sky-500" />
                <strong className="font-mono text-foreground">
                  {desktopPct}%
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Smartphone className="size-3.5 text-violet-500" />
                <strong className="font-mono text-foreground">
                  {mobilePct}%
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Tablet className="size-3.5 text-amber-500" />
                <strong className="font-mono text-foreground">
                  {tabletPct}%
                </strong>
              </span>
            </div>

            {healthSnap ? (
              <div className="ml-auto flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                <span>
                  Load{" "}
                  <strong className="text-foreground">
                    {healthSnap.performance.avgDomLoadMs > 0
                      ? `${healthSnap.performance.avgDomLoadMs}ms`
                      : "—"}
                  </strong>
                </span>
                <span
                  className={
                    healthSnap.crashes.openCount > 0
                      ? "font-semibold text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {healthSnap.crashes.openCount} crash
                  {healthSnap.crashes.openCount === 1 ? "" : "es"}
                </span>
              </div>
            ) : null}
          </div>

          {/* Inline Sources + Tech Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                From:
              </span>
              {sources.length === 0 ? (
                <span className="text-muted-foreground">No sources yet</span>
              ) : (
                sources.slice(0, 5).map((src, idx) => {
                  const share = Math.round(
                    (src.visitors / totalSourceVisitors) * 100
                  );
                  return (
                    <span
                      key={src.source}
                      className="inline-flex items-center gap-1.5 rounded-md bg-secondary/60 px-2 py-0.5 text-foreground"
                    >
                      <span
                        className={`size-1.5 rounded-full ${SOURCE_DOT_COLORS[idx % SOURCE_DOT_COLORS.length]}`}
                      />
                      <span>{formatSourceLabel(src.source)}</span>
                      <span className="font-mono text-muted-foreground">
                        {share}%
                      </span>
                    </span>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
              {(trafficSummary?.topBrowsers ?? []).slice(0, 2).map((b) => (
                <span
                  key={b.name}
                  className="rounded border border-border/70 px-1.5 py-0.5 text-foreground"
                >
                  {b.name}
                </span>
              ))}
              {(trafficSummary?.topOs ?? []).slice(0, 2).map((o) => (
                <span
                  key={o.name}
                  className="rounded border border-border/70 px-1.5 py-0.5"
                >
                  {o.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : tab === "sources" ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-border/60 pt-2.5 text-xs tabular-nums @md:grid-cols-2">
          {sources.length === 0 ? (
            <p className="py-2 text-muted-foreground">
              No storefront traffic sources recorded in this period.
            </p>
          ) : (
            sources.map((src, idx) => {
              const share = Math.round(
                (src.visitors / totalSourceVisitors) * 100
              );
              return (
                <div key={src.source} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-medium text-foreground">
                      {formatSourceLabel(src.source)}
                    </span>
                    <span className="shrink-0 font-mono text-muted-foreground">
                      {src.visitors.toLocaleString()} visitors ({share}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      style={{ width: `${Math.max(4, share)}%` }}
                      className={`h-full rounded-full ${SOURCE_DOT_COLORS[idx % SOURCE_DOT_COLORS.length]}`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-2.5 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Laptop className="size-3.5 text-sky-500" />
              <strong className="font-mono text-foreground">
                Desktop {desktopPct}%
              </strong>
              <span className="text-muted-foreground">({devices.desktop})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="size-3.5 text-violet-500" />
              <strong className="font-mono text-foreground">
                Mobile {mobilePct}%
              </strong>
              <span className="text-muted-foreground">({devices.mobile})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Tablet className="size-3.5 text-amber-500" />
              <strong className="font-mono text-foreground">
                Tablet {tabletPct}%
              </strong>
              <span className="text-muted-foreground">({devices.tablet})</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-muted-foreground">
              Live ({liveStore} store / {liveAdmin} admin):
            </span>
            {activePages.length === 0 ? (
              <span className="text-muted-foreground">No active pages</span>
            ) : (
              activePages.slice(0, 4).map((ap) => (
                <span
                  key={`${ap.surface}:${ap.path}`}
                  className="max-w-[150px] truncate rounded-md bg-secondary/70 px-2 py-0.5 font-mono text-[10.5px] text-foreground"
                >
                  {ap.path} ({ap.visitors})
                </span>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
