"use client";

import * as React from "react";
import { ShoppingBag } from "lucide-react";
import {
  formatCompactMoney,
  type OrderBreakdownData,
} from "./overview-types";

export function OrdersAovChartBox({
  sym,
  orderBreakdown,
}: {
  sym: string;
  orderBreakdown?: OrderBreakdownData;
}) {
  const uid = React.useId().replace(/:/g, "");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const [wrapEl, setWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ w: 420, h: 160 });

  React.useEffect(() => {
    if (!wrapEl) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 120 && h > 80) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [wrapEl]);

  const series = orderBreakdown?.dailyFinancials ?? [];
  const cod = orderBreakdown?.paymentMix.find((p) => p.method === "cod");
  const online = orderBreakdown?.paymentMix.find((p) => p.method === "online");
  const totalPayOrders = Math.max(
    1,
    (orderBreakdown?.paymentMix ?? []).reduce((s, p) => s + p.orders, 0)
  );
  const codPct = Math.round(((cod?.orders ?? 0) / totalPayOrders) * 100);
  const onlinePct = Math.round(((online?.orders ?? 0) / totalPayOrders) * 100);

  const totalOrders = series.reduce((sum, d) => sum + d.orders, 0);
  const avgPerDay = series.length > 0 ? totalOrders / series.length : 0;
  const periodAov = orderBreakdown?.aov ?? 0;

  const w = size.w;
  const h = size.h;
  const maxOrders = Math.max(1, ...series.map((d) => d.orders));
  const maxAov = Math.max(1, ...series.map((d) => d.aov));
  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null;

  const plotLeft = 32;
  const plotRight = w - 44;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 rounded-xl border border-border bg-card p-[clamp(12px,3.5cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShoppingBag className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Orders &amp; AOV Trend
            </h2>
            <p className="truncate text-[11px] tabular-nums text-muted-foreground">
              {hovered
                ? `${hovered.date} · ${hovered.orders} orders · AOV ${formatCompactMoney(hovered.aov, sym)}`
                : `Today: ${orderBreakdown?.todayOrders ?? 0} · COD ${codPct}% · Prepaid ${onlinePct}%`}
            </p>
          </div>
        </div>
      </div>

      {/* Compact 3-Card KPI Strip (Wishlist Insights Style) */}
      <div className="grid shrink-0 grid-cols-1 gap-2 text-xs tabular-nums @[280px]:grid-cols-3">
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Total Orders
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground">
            {totalOrders.toLocaleString()}
          </p>
        </div>
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Avg Order Value
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-orange-600 dark:text-amber-400">
            {formatCompactMoney(periodAov, sym)}
          </p>
        </div>
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Avg / Day
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground">
            {avgPerDay.toFixed(1)}
          </p>
        </div>
      </div>

      {/* Combined Orders + AOV Area/Line Chart (Wishlist Insights Style) */}
      <div
        ref={setWrapEl}
        className="relative min-h-[150px] w-full flex-1 overflow-hidden [.react-grid-item_&]:min-h-0"
      >
        {series.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">
            No order activity in this period.
          </p>
        ) : (
          <svg
            viewBox={`0 0 ${w} ${h}`}
            width={w}
            height={h}
            className="absolute inset-0 block h-full w-full"
            role="img"
            aria-label="Combined daily orders and average order value trend chart"
          >
            <defs>
              <linearGradient
                id={`ordersCombinedGrad-${uid}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {[0, 0.5, 1].map((ratio) => {
              const baseY = h - 24;
              const plotH = Math.max(45, h - 42);
              const y = baseY - ratio * plotH;
              return (
                <g key={ratio}>
                  <line
                    x1={plotLeft}
                    y1={y}
                    x2={plotRight}
                    y2={y}
                    stroke="currentColor"
                    className="text-border"
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                    strokeWidth={1}
                  />
                  <text
                    x={plotLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-muted-foreground font-mono text-[9.5px]"
                  >
                    {Math.round(maxOrders * ratio)}
                  </text>
                  <text
                    x={plotRight + 6}
                    y={y + 3}
                    textAnchor="start"
                    className="fill-orange-600 font-mono text-[9.5px] dark:fill-amber-400"
                  >
                    {formatCompactMoney(maxAov * ratio, sym)}
                  </text>
                </g>
              );
            })}

            {(() => {
              const n = series.length;
              const baseY = h - 24;
              const plotH = Math.max(45, h - 42);
              const stepX = n > 1 ? (plotRight - plotLeft) / (n - 1) : 0;

              const pts = series.map((pt, i) => ({
                x: n > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2,
                yOrd: baseY - (pt.orders / maxOrders) * plotH,
                yAov: baseY - (pt.aov / maxAov) * plotH,
                pt,
              }));

              const ordPath = pts
                .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yOrd}`)
                .join(" ");
              const ordArea = `${ordPath} L${pts[pts.length - 1]!.x},${baseY} L${pts[0]!.x},${baseY} Z`;
              const aovPath = pts
                .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yAov}`)
                .join(" ");

              return (
                <>
                  <path d={ordArea} fill={`url(#ordersCombinedGrad-${uid})`} />
                  <path
                    d={ordPath}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth={2}
                    className="dark:stroke-violet-400"
                  />
                  <path
                    d={aovPath}
                    fill="none"
                    stroke="#ea580c"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    className="dark:stroke-amber-400"
                  />
                  {pts.map((p, i) => {
                    const showLabel =
                      i === 0 ||
                      i === n - 1 ||
                      (w >= 260 && i === Math.floor(n / 2));
                    return (
                      <g
                        key={p.pt.date}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredIdx(i)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      >
                        <rect
                          x={p.x - Math.max(5, stepX / 2)}
                          y={12}
                          width={Math.max(10, stepX)}
                          height={Math.max(50, h - 28)}
                          fill="transparent"
                        />
                        {hoveredIdx === i ? (
                          <>
                            <circle
                              cx={p.x}
                              cy={p.yOrd}
                              r={3.5}
                              className="fill-violet-600 dark:fill-violet-400"
                            />
                            <circle
                              cx={p.x}
                              cy={p.yAov}
                              r={3.5}
                              className="fill-orange-600 dark:fill-amber-400"
                            />
                          </>
                        ) : null}
                        {showLabel ? (
                          <text
                            x={p.x}
                            y={h - 8}
                            textAnchor={
                              i === 0
                                ? "start"
                                : i === n - 1
                                  ? "end"
                                  : "middle"
                            }
                            className="fill-muted-foreground font-mono text-[9.5px]"
                          >
                            {p.pt.date.slice(5)}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </>
              );
            })()}
          </svg>
        )}
      </div>

      {/* Footer Legend */}
      <div className="flex shrink-0 items-center justify-between text-[11px] text-muted-foreground">
        <span>
          COD {codPct}% · Prepaid {onlinePct}%
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-violet-600 dark:bg-violet-400" /> Orders
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-orange-600 dark:bg-amber-400" /> AOV
          </span>
        </div>
      </div>
    </div>
  );
}
