"use client";

import * as React from "react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatCompactMoney,
  type ReturnsSummaryData,
  type ZonePerformanceItem,
} from "@/components/admin/overview/overview-types";

export function ZoneAndReturnsPanels({
  sym = "৳",
  zonePerformance,
  returnsSummary,
}: {
  sym?: string;
  zonePerformance?: ZonePerformanceItem[];
  returnsSummary?: ReturnsSummaryData;
}) {
  const zones = zonePerformance ?? [];
  const maxZoneRev = Math.max(1, ...zones.map((z) => z.revenue));

  return (
    <>
      {/* B5: Shipping Zone & City Profitability */}
      <Card className="col-span-1 md:col-span-3 xl:col-span-6">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Shipping Zone &amp; City Performance</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Revenue, delivery rate &amp; RTO risk by region
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {zones.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">
              No zone order data in this period.
            </p>
          ) : (
            zones.map((z) => {
              const barPct = Math.max(4, Math.round((z.revenue / maxZoneRev) * 100));
              return (
                <div
                  key={z.zoneName}
                  className="rounded-xl border border-border bg-secondary/35 px-3 py-2.5 tabular-nums"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {z.zoneName}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono">
                      <span className="font-semibold text-foreground">
                        {formatCompactMoney(z.revenue, sym)}
                      </span>
                      <span className="text-muted-foreground">
                        ({z.orders} ord)
                      </span>
                      <Badge
                        variant={
                          z.rtoRatePct > 15
                            ? "warning"
                            : "success"
                        }
                      >
                        {z.deliveryRatePct}% del · {z.rtoRatePct}% RTO
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      style={{ width: `${barPct}%` }}
                      className="h-full rounded-full bg-sky-500 dark:bg-sky-400"
                    />
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* B6: Returns, Refunds & Margin Leakage */}
      <Card className="col-span-1 md:col-span-3 xl:col-span-6">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Returns, Refunds &amp; Margin Leakage</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Refund methods, restock recovery &amp; top return reasons
            </p>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {formatCompactMoney(returnsSummary?.totalRefunded ?? 0, sym)} refunded
          </span>
        </CardHeader>
        <CardContent className="space-y-3 text-xs tabular-nums">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
            <div className="min-w-0 rounded-xl border border-border bg-secondary/35 p-2.5">
              <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
                Requests
              </p>
              <p className="mt-0.5 truncate font-mono text-base font-semibold text-foreground">
                {returnsSummary?.totalRequests ?? 0}
              </p>
              <p className="truncate text-[10.5px] text-muted-foreground">
                {returnsSummary?.pendingCount ?? 0} open ·{" "}
                {returnsSummary?.completedCount ?? 0} done
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-border bg-secondary/35 p-2.5">
              <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
                Store Credit
              </p>
              <p className="mt-0.5 truncate font-mono text-base font-semibold text-sky-600 dark:text-sky-400">
                {formatCompactMoney(
                  returnsSummary?.storeCreditRefunded ?? 0,
                  sym
                )}
              </p>
              <p className="truncate text-[10.5px] text-muted-foreground">
                Manual:{" "}
                {formatCompactMoney(
                  returnsSummary?.manualPayoutRefunded ?? 0,
                  sym
                )}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-border bg-secondary/35 p-2.5">
              <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
                Units Recovery
              </p>
              <p className="mt-0.5 truncate font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400">
                {returnsSummary?.restockedUnits ?? 0} restocked
              </p>
              <p className="truncate text-[10.5px] text-rose-600 dark:text-rose-400">
                {returnsSummary?.damagedUnits ?? 0} non-restock
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Top Return Reasons
            </p>
            {(returnsSummary?.topReasons ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-border py-4 text-center text-muted-foreground">
                No return requests in this period.
              </p>
            ) : (
              (returnsSummary?.topReasons ?? []).map((item) => (
                <div
                  key={item.reason}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-secondary/25 px-3 py-1.5"
                >
                  <span className="truncate text-foreground">{item.reason}</span>
                  <span className="shrink-0 font-mono font-semibold text-muted-foreground">
                    {item.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
