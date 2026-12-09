"use client";

import * as React from "react";
import { RollingNumber } from "@/components/admin/rolling-number";
import { cn } from "@/lib/utils";

export interface KpiTrendPoint {
  label: string;
  value: number;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M0,${pts[0]!.y.toFixed(1)} L180,${pts[0]!.y.toFixed(1)}`;

  let d = `M${pts[0]!.x.toFixed(1)},${pts[0]!.y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${midX},${p0.y.toFixed(1)} ${midX},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

export function KpiBentoCard({
  label,
  value,
  subtext,
  delta,
  deltaTone = "neutral",
  trend,
  trendDaysLabel,
  className,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "warning" | "neutral";
  icon?: React.ComponentType<{ className?: string }>;
  trend?: KpiTrendPoint[];
  trendTone?: "default" | "positive" | "sky" | "amber";
  trendDaysLabel?: string;
  highlight?: boolean;
  className?: string;
}) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  const deltaStyles = {
    positive:
      "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/18 dark:text-emerald-300",
    negative:
      "bg-rose-500/12 text-rose-700 dark:bg-rose-500/18 dark:text-rose-300",
    warning:
      "bg-amber-500/12 text-amber-700 dark:bg-amber-500/18 dark:text-amber-300",
    neutral:
      "bg-secondary text-muted-foreground dark:bg-white/[0.07] dark:text-zinc-300",
  }[deltaTone];

  const pts = React.useMemo(() => {
    if (!trend || trend.length === 0) return [];
    const vals = trend.map((t) => t.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const w = 180;
    const h = 44;
    const padX = 4;
    const padY = 6;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;
    const stepX = trend.length > 1 ? usableW / (trend.length - 1) : 0;

    return trend.map((t, i) => ({
      x: trend.length > 1 ? padX + i * stepX : w / 2,
      y: h - padY - ((t.value - min) / span) * usableH,
      label: t.label,
      value: t.value,
    }));
  }, [trend]);

  const linePath = React.useMemo(() => buildSmoothPath(pts), [pts]);
  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;
  const lastPt = pts.length > 0 ? pts[pts.length - 1]! : null;
  const midPt = pts.length > 3 ? pts[Math.floor(pts.length / 2)]! : null;

  return (
    <div
      className={cn(
        "group flex flex-col justify-between gap-[clamp(8px,3cqh,16px)] rounded-2xl border border-border/80 bg-card p-[clamp(12px,min(5cqw,10cqh),26px)] shadow-2xs transition-all duration-200 hover:border-foreground/15 hover:shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] dark:hover:border-white/15",
        className
      )}
    >
      {/* Top Row: Label + Soft Pill Badge with Hairline Divider */}
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-[clamp(6px,2.2cqh,12px)]">
        <span className="truncate text-[clamp(11px,min(4.4cqw,9cqh),16px)] font-normal text-muted-foreground">
          {label}
        </span>
        {delta ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-full px-[clamp(7px,2.2cqw,11px)] py-0.5 text-[clamp(9.5px,min(3.2cqw,6.8cqh),13px)] font-medium tabular-nums",
              deltaStyles
            )}
          >
            {delta}
          </span>
        ) : null}
      </div>

      {/* Middle Row: Clean Metric Value (Left) + Minimal Curved Line Sparkline (Right) */}
      <div className="flex min-h-0 flex-1 items-center justify-between gap-[clamp(10px,4cqw,24px)]">
        <p className="min-w-0 truncate text-[clamp(20px,min(11cqw,22cqh),56px)] font-normal leading-none tracking-[-0.03em] tabular-nums text-foreground">
          <RollingNumber value={value} />
        </p>

        {pts.length > 0 ? (
          <div
            className="flex min-w-[34%] max-w-[48%] flex-1 flex-col items-end justify-center gap-0.5"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <span className="font-mono text-[clamp(9px,min(2.8cqw,6cqh),11px)] text-muted-foreground">
              {hovered
                ? `${hovered.label.slice(5)}: ${hovered.value.toLocaleString()}`
                : trendDaysLabel
                  ? `Last ${trendDaysLabel}`
                  : ""}
            </span>
            <div className="relative h-[clamp(26px,15cqh,68px)] w-full">
              <svg
                viewBox="0 0 180 44"
                preserveAspectRatio="none"
                className="block h-full w-full overflow-visible"
                role="img"
                aria-label={`${label} trend`}
              >
                {linePath ? (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-foreground/75"
                  />
                ) : null}
                {pts.map((p, idx) => (
                  <rect
                    key={p.label}
                    x={Math.max(0, p.x - 180 / Math.max(2, pts.length * 2))}
                    y={0}
                    width={180 / Math.max(1, pts.length)}
                    height={44}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                ))}
              </svg>
              {/* Hollow endpoint / midpoint dots (un-stretched circular markers) */}
              {(hovered ? [hovered] : [midPt, lastPt].filter(Boolean)).map(
                (pt, i) =>
                  pt ? (
                    <span
                      key={i}
                      style={{
                        left: `${(pt.x / 180) * 100}%`,
                        top: `${(pt.y / 44) * 100}%`,
                      }}
                      className="pointer-events-none absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-foreground/80 bg-card"
                    />
                  ) : null
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Row: Subtle Description */}
      {subtext ? (
        <p className="truncate text-[clamp(10px,min(3.4cqw,7cqh),13px)] text-muted-foreground">
          {subtext}
        </p>
      ) : null}
    </div>
  );
}
