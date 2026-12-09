"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { Badge } from "@/components/ui/card";
import { vitalRating, type HealthSummaryPayload } from "./health-types";

export function WebVitalsBox({
  range,
  performance,
}: {
  range: "24h" | "7d";
  performance?: HealthSummaryPayload["performance"];
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 7 }}
      title={`Web Vitals & Load Time (${range})`}
      icon={Clock}
      bodyClassName="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3 @sm:grid-cols-5">
        {[
          {
            label: "TTFB",
            val: performance?.avgTtfbMs ?? 0,
            unit: "ms",
            rating: vitalRating("ttfb", performance?.avgTtfbMs ?? 0),
          },
          {
            label: "FCP",
            val: performance?.avgFcpMs ?? 0,
            unit: "ms",
            rating: vitalRating("fcp", performance?.avgFcpMs ?? 0),
          },
          {
            label: "LCP",
            val: performance?.avgLcpMs ?? 0,
            unit: "ms",
            rating: vitalRating("lcp", performance?.avgLcpMs ?? 0),
          },
          {
            label: "DOM Load",
            val: performance?.avgDomLoadMs ?? 0,
            unit: "ms",
            rating: vitalRating("dom", performance?.avgDomLoadMs ?? 0),
          },
          {
            label: "CLS",
            val: Number(performance?.avgCls ?? 0),
            unit: "",
            rating: vitalRating("cls", Number(performance?.avgCls ?? 0)),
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
        {(performance?.slowestPages.length ?? 0) === 0 ? (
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
                {performance?.slowestPages.map((p) => (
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
    </BentoBox>
  );
}
