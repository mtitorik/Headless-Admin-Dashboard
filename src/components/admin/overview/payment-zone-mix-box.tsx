"use client";

import * as React from "react";
import { CreditCard, MapPin } from "lucide-react";
import {
  formatCompactMoney,
  type OrderBreakdownData,
  type ZonePerformanceItem,
} from "./overview-types";

const PAYMENT_LABELS: Record<"cod" | "online" | "hybrid", string> = {
  cod: "Cash on Delivery",
  online: "Online Prepaid",
  hybrid: "Hybrid",
};

export function PaymentZoneMixBox({
  sym,
  paymentMix,
  zonePerformance,
}: {
  sym: string;
  paymentMix?: OrderBreakdownData["paymentMix"];
  zonePerformance?: ZonePerformanceItem[];
}) {
  const mix = paymentMix ?? [];
  const totalOrders = Math.max(
    1,
    mix.reduce((sum, p) => sum + p.orders, 0)
  );
  const zones = zonePerformance ?? [];

  return (
    <section className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-[clamp(12px,4cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CreditCard className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <h2 className="truncate text-sm font-semibold text-foreground">
            Payment &amp; Zone Mix
          </h2>
        </div>
      </div>

      {/* Payment method breakdown */}
      <div className="space-y-2 text-xs">
        {mix.map((p) => {
          const share = Math.round((p.orders / totalOrders) * 100);
          return (
            <div
              key={p.method}
              className="rounded-lg border border-border/60 bg-secondary/30 px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 tabular-nums">
                <span className="min-w-0 truncate font-medium text-foreground">
                  {PAYMENT_LABELS[p.method]}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {p.orders} ({share}%) · RTO{" "}
                  <span
                    className={
                      p.rtoRatePct > 15
                        ? "font-semibold text-rose-600 dark:text-rose-400"
                        : "text-foreground"
                    }
                  >
                    {p.rtoRatePct}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  style={{ width: `${share}%` }}
                  className={
                    p.method === "cod"
                      ? "h-full rounded-full bg-amber-500"
                      : p.method === "online"
                        ? "h-full rounded-full bg-emerald-500"
                        : "h-full rounded-full bg-sky-500"
                  }
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Shipping Zones */}
      <div className="space-y-1.5 text-xs">
        <p className="inline-flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
          <MapPin className="size-3" /> Top Zones
        </p>
        {zones.length === 0 ? (
          <p className="text-muted-foreground">No zone data in this period.</p>
        ) : (
          zones.slice(0, 3).map((z) => (
            <div
              key={z.zoneName}
              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-border/60 bg-secondary/25 px-2.5 py-1.5 tabular-nums"
            >
              <span className="min-w-0 truncate font-medium text-foreground">
                {z.zoneName}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {z.orders} ord · {formatCompactMoney(z.revenue, sym)} ·{" "}
                <span
                  className={
                    z.rtoRatePct > 15
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {z.deliveryRatePct}%
                </span>
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
