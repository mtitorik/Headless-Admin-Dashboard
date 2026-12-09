"use client";

import * as React from "react";
import Link from "next/link";
import { Activity, ArrowRight } from "lucide-react";
import { RollingNumber } from "@/components/admin/rolling-number";
import type { OverviewHealthSnapshot } from "./overview-types";

export function SiteHealthBox({
  healthSnap,
}: {
  healthSnap: OverviewHealthSnapshot | null;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
            <Activity className="size-4 text-emerald-500" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Site Health &amp; Live Traffic
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Admin Dashboard + Storefront telemetry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              healthSnap?.overallStatus === "incident"
                ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : healthSnap?.overallStatus === "degraded"
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                healthSnap?.overallStatus === "incident"
                  ? "bg-rose-500"
                  : healthSnap?.overallStatus === "degraded"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
            />
            {healthSnap?.overallStatus === "incident"
              ? "Incident"
              : healthSnap?.overallStatus === "degraded"
                ? "Degraded"
                : "Healthy"}
          </span>
          <Link
            href="/admin/health"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            View Details <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 @xs:grid-cols-2 @md:grid-cols-4">
        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[11px] text-muted-foreground">Active Right Now</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {healthSnap ? <RollingNumber value={healthSnap.activeVisitors.total} /> : "—"}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {healthSnap
              ? `${healthSnap.activeVisitors.bySurface.storefront} store · ${healthSnap.activeVisitors.bySurface.admin} admin`
              : "Loading..."}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[11px] text-muted-foreground">Avg Load Time</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {healthSnap && healthSnap.performance.avgDomLoadMs > 0 ? (
              <RollingNumber value={`${healthSnap.performance.avgDomLoadMs} ms`} />
            ) : (
              "—"
            )}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {healthSnap?.performance.avgLcpMs
              ? `LCP ${healthSnap.performance.avgLcpMs} ms`
              : "Waiting for samples"}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[11px] text-muted-foreground">DB Latency</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {healthSnap ? (
              <RollingNumber value={`${healthSnap.infrastructure.dbLatencyMs} ms`} />
            ) : (
              "—"
            )}
          </p>
          <p className="text-[10.5px] text-muted-foreground">PostgreSQL live ping</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[11px] text-muted-foreground">Open Crashes</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              (healthSnap?.crashes.openCount ?? 0) > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {healthSnap ? <RollingNumber value={healthSnap.crashes.openCount} /> : "—"}
          </p>
          <p className="text-[10.5px] text-muted-foreground">Frontend &amp; API 5xx</p>
        </div>
      </div>
    </div>
  );
}
