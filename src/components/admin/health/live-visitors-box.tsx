"use client";

import * as React from "react";
import { Activity, Laptop, Smartphone, Tablet } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { Badge } from "@/components/ui/card";
import type { HealthSummaryPayload } from "./health-types";

export function LiveVisitorsBox({
  activeVisitors,
}: {
  activeVisitors?: HealthSummaryPayload["activeVisitors"];
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 5 }}
      title="Live Active Pages"
      icon={Activity}
      headerAction={
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {activeVisitors?.total ?? 0} online
        </span>
      }
      bodyClassName="space-y-4"
    >
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
          <Laptop className="mx-auto mb-1 size-4 text-muted-foreground" />
          <p className="font-mono text-sm font-semibold tabular-nums">
            {activeVisitors?.byDevice.desktop ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground">Desktop</p>
        </div>
        <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
          <Smartphone className="mx-auto mb-1 size-4 text-muted-foreground" />
          <p className="font-mono text-sm font-semibold tabular-nums">
            {activeVisitors?.byDevice.mobile ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground">Mobile</p>
        </div>
        <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
          <Tablet className="mx-auto mb-1 size-4 text-muted-foreground" />
          <p className="font-mono text-sm font-semibold tabular-nums">
            {activeVisitors?.byDevice.tablet ?? 0}
          </p>
          <p className="text-[11px] text-muted-foreground">Tablet</p>
        </div>
      </div>

      {(activeVisitors?.activePages.length ?? 0) === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          No active sessions in the last 90 seconds.
        </p>
      ) : (
        <div className="divide-y divide-border/70 rounded-xl border border-border">
          {activeVisitors?.activePages.map((p) => (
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
    </BentoBox>
  );
}
