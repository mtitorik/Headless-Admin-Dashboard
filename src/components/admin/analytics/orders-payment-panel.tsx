"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatCompactMoney,
  type OrderBreakdownData,
} from "@/components/admin/overview/overview-types";

const PAYMENT_LABELS: Record<"cod" | "online" | "hybrid", string> = {
  cod: "Cash on Delivery (COD)",
  online: "Online Prepaid",
  hybrid: "Hybrid",
};

export function OrdersPaymentPanel({
  sym = "৳",
  orderBreakdown,
}: {
  sym?: string;
  orderBreakdown?: OrderBreakdownData;
}) {
  const mix = orderBreakdown?.paymentMix ?? [];
  const totalPayOrders = Math.max(
    1,
    mix.reduce((s, p) => s + p.orders, 0)
  );
  const hourly = orderBreakdown?.hourlyDistribution ?? [];
  const maxHourOrders = Math.max(1, ...hourly.map((h) => h.orders));
  const peakHour = [...hourly].sort((a, b) => b.orders - a.orders)[0];

  const counts = orderBreakdown?.statusCounts;
  const statusRows = [
    { label: "Pending", val: counts?.pending ?? 0, dot: "bg-amber-500" },
    { label: "Confirmed", val: counts?.confirmed ?? 0, dot: "bg-sky-500" },
    { label: "Packed", val: counts?.packed ?? 0, dot: "bg-indigo-500" },
    { label: "Shipped", val: counts?.shipped ?? 0, dot: "bg-violet-500" },
    { label: "Delivered", val: counts?.delivered ?? 0, dot: "bg-emerald-500" },
    { label: "RTO", val: counts?.rto ?? 0, dot: "bg-rose-500" },
    { label: "Cancelled", val: counts?.cancelled ?? 0, dot: "bg-zinc-400" },
  ];

  return (
    <Card className="col-span-1 md:col-span-6 xl:col-span-12">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Orders, Payment Mix &amp; Peak Hours</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Status distribution, COD vs. Prepaid RTO risk, and hourly order velocity (UTC)
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {orderBreakdown?.totalOrders ?? 0} total · Today{" "}
          {orderBreakdown?.todayOrders ?? 0}
        </span>
      </CardHeader>
      <CardContent className="grid gap-5 lg:grid-cols-2 text-xs">
        {/* Left: Status + Payment Mix */}
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Order Status Breakdown
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {statusRows.map((s) => (
                <div
                  key={s.label}
                  className="min-w-0 rounded-xl border border-border bg-secondary/35 px-2.5 py-2 tabular-nums"
                >
                  <span className="inline-flex max-w-full items-center gap-1.5 text-[10.5px] text-muted-foreground">
                    <span className={`size-1.5 shrink-0 rounded-full ${s.dot}`} />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                    {s.val}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Payment Method vs. RTO Risk
            </p>
            <div className="space-y-2">
              {mix.map((p) => {
                const share = Math.round((p.orders / totalPayOrders) * 100);
                return (
                  <div
                    key={p.method}
                    className="rounded-xl border border-border bg-secondary/35 px-3 py-2 tabular-nums"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="font-medium text-foreground">
                        {PAYMENT_LABELS[p.method]}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {p.orders} ({share}%) ·{" "}
                        {formatCompactMoney(p.revenue, sym)} · RTO{" "}
                        <span
                          className={
                            p.rtoRatePct > 15
                              ? "font-semibold text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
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
          </div>
        </div>

        {/* Right: Hourly Order Velocity */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-secondary/25 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Orders by Hour of Day (UTC)
            </p>
            {peakHour && peakHour.orders > 0 ? (
              <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                Peak: {String(peakHour.hour).padStart(2, "0")}:00 ({peakHour.orders})
              </span>
            ) : null}
          </div>

          <div className="mt-4 flex h-40 items-end gap-1">
            {hourly.map((slot) => {
              const pct =
                slot.orders > 0
                  ? Math.max(8, Math.round((slot.orders / maxHourOrders) * 100))
                  : 3;
              const isPeak =
                peakHour && peakHour.orders > 0 && slot.hour === peakHour.hour;
              return (
                <div
                  key={slot.hour}
                  title={`${String(slot.hour).padStart(2, "0")}:00 UTC — ${slot.orders} orders`}
                  className="group flex h-full flex-1 flex-col items-center justify-end"
                >
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full rounded-t-sm transition-colors ${
                      slot.orders === 0
                        ? "bg-border/60"
                        : isPeak
                          ? "bg-indigo-500 dark:bg-indigo-400"
                          : "bg-sky-500/70 group-hover:bg-sky-500 dark:bg-sky-400/70"
                    }`}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:00</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
