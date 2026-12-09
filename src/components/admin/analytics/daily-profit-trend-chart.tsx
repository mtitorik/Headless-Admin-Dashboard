"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import {
  formatCompactMoney,
  type DailyFinancialPoint,
} from "@/components/admin/overview/overview-types";

export function DailyProfitTrendChart({
  sym = "৳",
  dailyFinancials,
}: {
  sym?: string;
  dailyFinancials: DailyFinancialPoint[];
}) {
  const [mode, setMode] = React.useState<"profit" | "orders">("profit");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const [wrapEl, setWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ w: 860, h: 240 });

  React.useEffect(() => {
    if (!wrapEl) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 180 && h > 120) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [wrapEl]);

  const w = size.w;
  const h = size.h;
  const hovered = hoveredIdx !== null ? dailyFinancials[hoveredIdx] : null;

  const { minVal, maxVal } = React.useMemo(() => {
    if (dailyFinancials.length === 0) return { minVal: 0, maxVal: 100 };
    if (mode === "orders") {
      const mx = Math.max(1, ...dailyFinancials.map((d) => d.orders));
      return { minVal: 0, maxVal: mx };
    }
    let mn = 0;
    let mx = 1;
    for (const d of dailyFinancials) {
      mn = Math.min(mn, d.netProfit);
      mx = Math.max(mx, d.revenue, d.totalCost, d.netProfit);
    }
    return { minVal: mn, maxVal: mx };
  }, [dailyFinancials, mode]);

  const range = Math.max(1, maxVal - minVal);
  const padTop = 18;
  const padBottom = 30;
  const plotLeft = 56;
  const plotRight = w - 16;
  const plotH = Math.max(80, h - padTop - padBottom);
  const toY = (v: number) => padTop + ((maxVal - v) / range) * plotH;
  const zeroY = toY(0);

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>
            {mode === "profit"
              ? "Daily Revenue, Cost & Net Profit"
              : "Daily Order Volume & AOV"}
          </CardTitle>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {hovered
              ? mode === "profit"
                ? `${hovered.date} · Sales ${formatCompactMoney(hovered.revenue, sym)} · Costs ${formatCompactMoney(hovered.totalCost, sym)} · Net Profit ${hovered.netProfit < 0 ? "-" : ""}${formatCompactMoney(Math.abs(hovered.netProfit), sym)}`
                : `${hovered.date} · ${hovered.orders} orders · AOV ${formatCompactMoney(hovered.aov, sym)}`
              : mode === "profit"
                ? "Day-by-day comparison of Gross Sales, Total Costs (COGS + Ads + Shipping Loss + Discounts), and Net Profit"
                : "Daily completed order count across the selected date range"}
          </p>
        </div>
        <SegmentedTabs
          layoutId="analytics-daily-profit-mode"
          value={mode}
          onChange={setMode}
          items={[
            { value: "profit", label: "Revenue & Profit" },
            { value: "orders", label: "Daily Orders" },
          ]}
        />
      </CardHeader>

      <CardContent className="space-y-3">
        <div
          ref={setWrapEl}
          className="relative h-[240px] w-full overflow-hidden"
        >
          {dailyFinancials.length === 0 ? (
            <p className="py-20 text-center text-xs text-muted-foreground">
              No financial data in this date range.
            </p>
          ) : (
            <svg
              viewBox={`0 0 ${w} ${h}`}
              width={w}
              height={h}
              className="absolute inset-0 block h-full w-full"
              role="img"
              aria-label="Daily revenue, cost, and net profit chart"
            >
              {[0, 0.5, 1].map((r) => {
                const tickVal = minVal + r * range;
                const y = toY(tickVal);
                return (
                  <g key={r}>
                    <line
                      x1={plotLeft}
                      y1={y}
                      x2={plotRight}
                      y2={y}
                      stroke="currentColor"
                      className="text-border"
                      strokeDasharray={r === 0 ? undefined : "3 3"}
                      strokeWidth={1}
                    />
                    <text
                      x={plotLeft - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-muted-foreground font-mono text-[10px]"
                    >
                      {mode === "orders"
                        ? Math.round(tickVal)
                        : `${tickVal < 0 ? "-" : ""}${formatCompactMoney(Math.abs(tickVal), sym)}`}
                    </text>
                  </g>
                );
              })}

              {minVal < 0 && mode === "profit" ? (
                <line
                  x1={plotLeft}
                  y1={zeroY}
                  x2={plotRight}
                  y2={zeroY}
                  stroke="currentColor"
                  className="text-muted-foreground/50"
                  strokeWidth={1}
                />
              ) : null}

              {(() => {
                const n = dailyFinancials.length;
                const stepX = n > 1 ? (plotRight - plotLeft) / (n - 1) : 0;
                const pts = dailyFinancials.map((d, i) => ({
                  x: n > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2,
                  yRev: toY(d.revenue),
                  yCost: toY(d.totalCost),
                  yProfit: toY(d.netProfit),
                  yOrd: toY(d.orders),
                  d,
                }));

                const barW = Math.min(
                  24,
                  Math.max(4, ((plotRight - plotLeft) / Math.max(1, n)) * 0.6)
                );

                const revPath = pts
                  .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yRev}`)
                  .join(" ");
                const costPath = pts
                  .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yCost}`)
                  .join(" ");
                const profitPath = pts
                  .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yProfit}`)
                  .join(" ");

                return (
                  <>
                    {mode === "profit" ? (
                      <>
                        <path
                          d={revPath}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth={2}
                          className="dark:stroke-sky-400"
                        />
                        <path
                          d={costPath}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.75}
                          strokeDasharray="4 3"
                          className="dark:stroke-amber-400"
                        />
                        <path
                          d={profitPath}
                          fill="none"
                          stroke="#059669"
                          strokeWidth={2.25}
                          className="dark:stroke-emerald-400"
                        />
                      </>
                    ) : (
                      pts.map((p, i) => {
                        const barH = Math.max(
                          p.d.orders > 0 ? 3 : 0,
                          zeroY - p.yOrd
                        );
                        return (
                          <rect
                            key={p.d.date}
                            x={p.x - barW / 2}
                            y={zeroY - barH}
                            width={barW}
                            height={barH}
                            rx={3}
                            className={
                              hoveredIdx === i
                                ? "fill-indigo-500 dark:fill-indigo-400"
                                : "fill-indigo-500/75 dark:fill-indigo-400/75"
                            }
                          />
                        );
                      })
                    )}

                    {pts.map((p, i) => {
                      const showLabel =
                        i === 0 ||
                        i === n - 1 ||
                        (w >= 280 && i === Math.floor(n / 2)) ||
                        (w >= 460 &&
                          n > 12 &&
                          (i === Math.floor(n / 4) ||
                            i === Math.floor((3 * n) / 4)));
                      return (
                        <g
                          key={`hit-${p.d.date}`}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredIdx(i)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        >
                          <rect
                            x={p.x - Math.max(6, stepX / 2)}
                            y={padTop}
                            width={Math.max(12, stepX)}
                            height={plotH}
                            fill="transparent"
                          />
                          {hoveredIdx === i ? (
                            <>
                              <line
                                x1={p.x}
                                y1={padTop}
                                x2={p.x}
                                y2={padTop + plotH}
                                stroke="currentColor"
                                className="text-muted-foreground/35"
                                strokeDasharray="2 2"
                              />
                              {mode === "profit" ? (
                                <>
                                  <circle cx={p.x} cy={p.yRev} r={3.5} fill="#0284c7" />
                                  <circle cx={p.x} cy={p.yCost} r={3} fill="#f59e0b" />
                                  <circle cx={p.x} cy={p.yProfit} r={4} fill="#059669" />
                                </>
                              ) : null}
                            </>
                          ) : null}
                          {showLabel ? (
                            <text
                              x={p.x}
                              y={h - 10}
                              textAnchor={
                                i === 0
                                  ? "start"
                                  : i === n - 1
                                    ? "end"
                                    : "middle"
                              }
                              className="fill-muted-foreground font-mono text-[10px]"
                            >
                              {p.d.date.slice(5)}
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

        {mode === "profit" ? (
          <div className="flex flex-wrap items-center justify-end gap-4 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-sky-500" /> Gross Sales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-amber-500" /> Total Costs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500" /> Net Profit
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
