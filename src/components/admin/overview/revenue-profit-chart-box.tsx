"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatCompactMoney } from "./overview-types";

export interface ProfitBarItem {
  label: string;
  short: string;
  val: number;
  display: string;
  color: string;
  darkColor: string;
}

export function RevenueProfitChartBox({
  sym,
  grossSalesNum,
  netProfitNum,
  profitBars,
}: {
  sym: string;
  grossSalesNum: number;
  netProfitNum: number;
  profitBars: ProfitBarItem[];
}) {
  const [hoveredBarIdx, setHoveredBarIdx] = React.useState<number | null>(null);
  const [wrapEl, setWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ w: 760, h: 220 });

  React.useEffect(() => {
    if (!wrapEl) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 140 && h > 90) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  }, [wrapEl]);

  const profitW = size.w;
  const profitH = size.h;
  const profitChartMax = Math.max(1, ...profitBars.map((b) => b.val));

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-4 rounded-xl border border-border bg-card p-[clamp(12px,3cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-foreground">
            Revenue vs. Net Profit Breakdown
          </h2>
          <p className="truncate text-xs tabular-nums text-muted-foreground">
            {hoveredBarIdx !== null && profitBars[hoveredBarIdx]
              ? `${profitBars[hoveredBarIdx]!.label}: ${profitBars[hoveredBarIdx]!.display} (${
                  grossSalesNum > 0
                    ? ((profitBars[hoveredBarIdx]!.val / grossSalesNum) * 100).toFixed(1)
                    : "0.0"
                }% of sales)`
              : `Gross Sales ${formatCompactMoney(grossSalesNum, sym)} → Net Profit ${
                  netProfitNum < 0 ? "-" : ""
                }${formatCompactMoney(Math.abs(netProfitNum), sym)}`}
          </p>
        </div>
        <Link
          href="/admin/analytics"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Full Analytics <ArrowRight className="size-3.5" />
        </Link>
      </div>

      <div ref={setWrapEl} className="relative min-h-[160px] w-full flex-1 overflow-hidden [.react-grid-item_&]:min-h-0">
        <svg
          viewBox={`0 0 ${profitW} ${profitH}`}
          width={profitW}
          height={profitH}
          className="absolute inset-0 block h-full w-full"
          role="img"
          aria-label="Revenue vs Net Profit column graph"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const baseY = profitH - 32;
            const plotH = Math.max(60, profitH - 58);
            const y = baseY - ratio * plotH;
            const val = profitChartMax * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={56}
                  y1={y}
                  x2={profitW - 12}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={48}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground font-mono text-[10px]"
                >
                  {formatCompactMoney(val, sym)}
                </text>
              </g>
            );
          })}

          {profitBars.map((bar, idx) => {
            const baseY = profitH - 32;
            const plotH = Math.max(60, profitH - 58);
            const plotLeft = 60;
            const plotRight = profitW - 12;
            const slotW = (plotRight - plotLeft) / profitBars.length;
            const barW = Math.min(64, Math.max(18, slotW * 0.5));
            const x = plotLeft + idx * slotW + (slotW - barW) / 2;
            const barH = Math.max(
              bar.val > 0 ? 4 : 0,
              (bar.val / profitChartMax) * plotH
            );
            const y = baseY - barH;
            const isHovered = hoveredBarIdx === idx;
            const dimmed = hoveredBarIdx !== null && !isHovered;

            return (
              <g
                key={bar.label}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredBarIdx(idx)}
                onMouseLeave={() => setHoveredBarIdx(null)}
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={bar.color}
                  opacity={dimmed ? 0.35 : 0.92}
                  className="transition-opacity duration-200 dark:hidden"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={bar.darkColor}
                  opacity={dimmed ? 0.35 : 0.92}
                  className="hidden transition-opacity duration-200 dark:block"
                />
                <text
                  x={x + barW / 2}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  className={`font-mono text-[10px] font-semibold transition-opacity ${
                    isHovered ? "fill-foreground" : "fill-muted-foreground"
                  }`}
                >
                  {formatCompactMoney(
                    bar.label === "Net Profit" ? netProfitNum : bar.val,
                    sym
                  )}
                </text>
                <text
                  x={x + barW / 2}
                  y={profitH - 12}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[11px] font-medium"
                >
                  {bar.short}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
