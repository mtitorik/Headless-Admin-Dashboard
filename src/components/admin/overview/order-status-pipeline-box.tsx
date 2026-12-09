"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import {
  formatCompactMoney,
  type OrderBreakdownData,
} from "./overview-types";

const PIPELINE_STAGES: Array<{
  key: keyof OrderBreakdownData["statusCounts"];
  label: string;
  queryStatus: string;
  barClass: string;
  dotClass: string;
}> = [
  {
    key: "pending",
    label: "Pending",
    queryStatus: "pending",
    barClass: "bg-amber-500",
    dotClass: "bg-amber-500",
  },
  {
    key: "confirmed",
    label: "Confirmed",
    queryStatus: "confirmed",
    barClass: "bg-sky-500",
    dotClass: "bg-sky-500",
  },
  {
    key: "packed",
    label: "Packed",
    queryStatus: "packed",
    barClass: "bg-indigo-500",
    dotClass: "bg-indigo-500",
  },
  {
    key: "shipped",
    label: "Shipped",
    queryStatus: "shipped",
    barClass: "bg-violet-500",
    dotClass: "bg-violet-500",
  },
  {
    key: "delivered",
    label: "Delivered",
    queryStatus: "delivered",
    barClass: "bg-emerald-500",
    dotClass: "bg-emerald-500",
  },
  {
    key: "rto",
    label: "RTO",
    queryStatus: "returned",
    barClass: "bg-rose-500",
    dotClass: "bg-rose-500",
  },
  {
    key: "cancelled",
    label: "Cancelled",
    queryStatus: "cancelled",
    barClass: "bg-zinc-400 dark:bg-zinc-600",
    dotClass: "bg-zinc-400 dark:bg-zinc-600",
  },
];

export function OrderStatusPipelineBox({
  sym,
  orderBreakdown,
}: {
  sym: string;
  orderBreakdown?: OrderBreakdownData;
}) {
  const counts = orderBreakdown?.statusCounts;
  const total = orderBreakdown?.totalOrders ?? 0;

  return (
    <section className="flex flex-col justify-between gap-3.5 rounded-xl border border-border bg-card p-[clamp(12px,3cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Package className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            Orders Pipeline
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span className="rounded-md bg-secondary/70 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
            Today: {orderBreakdown?.todayOrders ?? 0}
          </span>
          <span className="rounded-md bg-secondary/70 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
            AOV: {formatCompactMoney(orderBreakdown?.aov ?? 0, sym)}
          </span>
          <span className="font-mono text-muted-foreground">
            {total} total
          </span>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Orders <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Proportional status bar */}
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
        {total > 0 ? (
          PIPELINE_STAGES.map((stage) => {
            const val = counts?.[stage.key] ?? 0;
            if (val <= 0) return null;
            const pct = (val / total) * 100;
            return (
              <div
                key={stage.key}
                style={{ width: `${pct}%` }}
                title={`${stage.label}: ${val} (${pct.toFixed(1)}%)`}
                className={`${stage.barClass} h-full transition-all duration-300`}
              />
            );
          })
        ) : (
          <div className="h-full w-full bg-secondary" />
        )}
      </div>

      {/* Clickable stage tiles */}
      <div className="grid grid-cols-2 gap-2 text-xs @xs:grid-cols-3 @md:grid-cols-4 @3xl:grid-cols-7">
        {PIPELINE_STAGES.map((stage) => {
          const val = counts?.[stage.key] ?? 0;
          const pct = total > 0 ? Math.round((val / total) * 100) : 0;
          return (
            <Link
              key={stage.key}
              href={`/admin/orders?status=${stage.queryStatus}`}
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-border/70 bg-secondary/35 px-2.5 py-2 transition-colors hover:bg-secondary/65"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <span className={`size-1.5 shrink-0 rounded-full ${stage.dotClass}`} />
                  <span className="truncate">{stage.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                  {pct}%
                </span>
              </div>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
                {val}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
