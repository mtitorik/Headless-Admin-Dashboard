"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface InsightDonutSegment {
  name: string;
  /** Non-negative value used to draw the donut slice */
  value: number;
  /** Optional signed value to display on the card (e.g. negative Net Profit) */
  displayValue?: number;
  /** Highlights value in rose red when negative */
  negative?: boolean;
  description?: string;
}

export interface InsightDonutAnchorCard {
  name: string;
  value: number;
  badge?: string;
  description?: string;
}

const SEGMENT_PALETTE = [
  { solid: "#3B82F6", gradient: ["#3B82F6", "#6366F1"] as const },
  { solid: "#22C55E", gradient: ["#22C55E", "#4ADE80"] as const },
  { solid: "#8B5CF6", gradient: ["#8B5CF6", "#A78BFA"] as const },
  { solid: "#EC4899", gradient: ["#EC4899", "#F43F5E"] as const },
  { solid: "#F59E0B", gradient: ["#F59E0B", "#FB923C"] as const },
  { solid: "#06B6D4", gradient: ["#06B6D4", "#38BDF8"] as const },
];

export function InteractiveInsightDonut({
  data,
  anchorCard,
  title,
  subtitle,
  centerLabel = "Total",
  currencySymbol = "৳",
  showCurrency = true,
  numberFormat = "auto",
  donutThickness = 36,
  gapSize = 3,
  useGradients = true,
  headerRight,
  className,
}: {
  data: InsightDonutSegment[];
  /** Optional 100% summary card (e.g. Total Sales) displayed as Card #1 without double-counting in the donut */
  anchorCard?: InsightDonutAnchorCard;
  title: string;
  subtitle?: string;
  centerLabel?: string;
  currencySymbol?: string;
  showCurrency?: boolean;
  numberFormat?: "auto" | "none" | "K" | "M";
  donutThickness?: number;
  gapSize?: number;
  useGradients?: boolean;
  headerRight?: React.ReactNode;
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, "");
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const [hiddenSegments, setHiddenSegments] = React.useState<Set<number>>(
    () => new Set()
  );

  // Reset hidden/hover state when dataset changes (e.g., switching tabs)
  const dataKey = React.useMemo(
    () => data.map((d) => `${d.name}:${d.value}`).join("|"),
    [data]
  );
  React.useEffect(() => {
    setHiddenSegments(new Set());
    setHoveredIndex(null);
  }, [dataKey]);

  const visibleData = React.useMemo(
    () =>
      data
        .map((segment, originalIndex) => ({ segment, originalIndex }))
        .filter(
          ({ segment, originalIndex }) =>
            segment.value > 0 && !hiddenSegments.has(originalIndex)
        ),
    [data, hiddenSegments]
  );

  const total = React.useMemo(
    () => visibleData.reduce((sum, d) => sum + d.segment.value, 0),
    [visibleData]
  );

  const formatNumber = React.useCallback(
    (num: number) => {
      const sign = num < 0 ? "-" : "";
      const abs = Math.abs(num);
      const prefix = showCurrency ? `${sign}${currencySymbol}` : sign;
      if (
        numberFormat === "K" ||
        (numberFormat === "auto" && abs >= 10_000 && abs < 1_000_000)
      ) {
        return `${prefix}${(abs / 1000).toFixed(1)}K`;
      }
      if (numberFormat === "M" || (numberFormat === "auto" && abs >= 1_000_000)) {
        return `${prefix}${(abs / 1_000_000).toFixed(2)}M`;
      }
      if (showCurrency) {
        return `${prefix}${abs.toLocaleString("en-US", {
          maximumFractionDigits: 0,
        })}`;
      }
      return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
    },
    [numberFormat, showCurrency, currencySymbol]
  );

  const segments = React.useMemo(() => {
    if (total <= 0 || visibleData.length === 0) return [];
    const size = 280;
    const radius = size / 2 - donutThickness / 2 - 4;
    const effectiveGap = visibleData.length === 1 ? 0 : gapSize;
    let currentAngle = -90;

    return visibleData.map(({ segment, originalIndex }) => {
      const percentage = (segment.value / total) * 100;
      const rawAngle = (percentage / 100) * 360 - effectiveGap;
      // Clamp to 359.5° so a single 100% arc never collapses in SVG
      const angle = Math.min(359.5, Math.max(2, rawAngle));
      const startAngle = currentAngle;
      const endAngle = currentAngle + angle;
      const startRad = (startAngle * Math.PI) / 180;
      const endRad = (endAngle * Math.PI) / 180;
      const x1 = size / 2 + radius * Math.cos(startRad);
      const y1 = size / 2 + radius * Math.sin(startRad);
      const x2 = size / 2 + radius * Math.cos(endRad);
      const y2 = size / 2 + radius * Math.sin(endRad);
      const largeArc = angle > 180 ? 1 : 0;
      const path = `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;
      currentAngle += angle + effectiveGap;

      return {
        path,
        percentage,
        color: SEGMENT_PALETTE[originalIndex % SEGMENT_PALETTE.length]!,
        segment,
        originalIndex,
      };
    });
  }, [visibleData, total, donutThickness, gapSize]);

  const activeItem = hoveredIndex !== null ? segments[hoveredIndex] : null;
  const centerValue = activeItem
    ? (activeItem.segment.displayValue ?? activeItem.segment.value)
    : anchorCard
      ? anchorCard.value
      : total;
  const pctDenominator = anchorCard && anchorCard.value > 0 ? anchorCard.value : total;

  function toggleSegment(originalIndex: number) {
    setHiddenSegments((prev) => {
      const next = new Set(prev);
      if (next.has(originalIndex)) {
        next.delete(originalIndex);
      } else {
        next.add(originalIndex);
      }
      return next;
    });
    setHoveredIndex(null);
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]",
        className
      )}
    >
      {/* Signature subtle radial indigo glow in Dark Mode */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 opacity-0 transition-opacity duration-300 dark:opacity-100"
        style={{
          background:
            "radial-gradient(circle, rgba(99,102,241,0.13) 0%, transparent 68%)",
        }}
      />

      <div className="relative z-10 flex flex-col gap-6">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-foreground">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          {headerRight}
        </div>

        {/* Chart + Interactive Legend Split */}
        <div className="grid items-center gap-6 lg:grid-cols-12">
          {/* Donut SVG */}
          <div className="relative flex items-center justify-center lg:col-span-5">
            {segments.length === 0 ? (
              <div className="flex size-[260px] flex-col items-center justify-center rounded-full border border-dashed border-border bg-secondary/30 text-center">
                <p className="text-sm font-medium text-foreground">No active slices</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click any legend card to show data
                </p>
              </div>
            ) : (
              <div className="relative flex items-center justify-center">
                <motion.svg
                  key={dataKey}
                  width="280"
                  height="280"
                  viewBox="0 0 280 280"
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-visible"
                >
                  <defs>
                    {useGradients
                      ? SEGMENT_PALETTE.map((c, idx) => (
                          <linearGradient
                            key={idx}
                            id={`donut-grad-${uid}-${idx}`}
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="100%"
                          >
                            <stop offset="0%" stopColor={c.gradient[0]} />
                            <stop offset="100%" stopColor={c.gradient[1]} />
                          </linearGradient>
                        ))
                      : null}
                  </defs>

                  {/* Subtle background track ring */}
                  <circle
                    cx="140"
                    cy="140"
                    r={140 - donutThickness / 2 - 4}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={donutThickness}
                    className="text-secondary/70 dark:text-white/[0.04]"
                  />

                  {segments.map((seg, i) => {
                    const gradIdx = seg.originalIndex % SEGMENT_PALETTE.length;
                    const dimmed = hoveredIndex !== null && hoveredIndex !== i;
                    return (
                      <motion.path
                        key={`${seg.segment.name}-${seg.originalIndex}`}
                        d={seg.path}
                        fill="none"
                        stroke={
                          useGradients
                            ? `url(#donut-grad-${uid}-${gradIdx})`
                            : seg.color.solid
                        }
                        strokeWidth={
                          hoveredIndex === i ? donutThickness + 4 : donutThickness
                        }
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{
                          pathLength: 1,
                          opacity: dimmed ? 0.3 : 1,
                        }}
                        transition={{
                          pathLength: {
                            duration: 0.75,
                            delay: i * 0.08,
                            ease: [0.22, 1, 0.36, 1],
                          },
                          opacity: { duration: 0.2 },
                        }}
                        className="cursor-pointer transition-[stroke-width] duration-200"
                        onMouseEnter={() => setHoveredIndex(i)}
                        onMouseLeave={() => setHoveredIndex(null)}
                      />
                    );
                  })}
                </motion.svg>

                {/* Dynamic Center Readout */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
                  <span className="max-w-[140px] truncate text-xs font-medium text-muted-foreground">
                    {activeItem ? activeItem.segment.name : centerLabel}
                  </span>
                  <span className="mt-1 text-2xl font-bold tracking-[-0.03em] tabular-nums text-foreground sm:text-3xl">
                    {formatNumber(centerValue)}
                  </span>
                  {activeItem ? (
                    <span className="mt-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
                      {activeItem.percentage.toFixed(1)}%
                    </span>
                  ) : (
                    <span className="mt-0.5 text-[11px] text-muted-foreground">
                      {visibleData.length} active segment(s)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Interactive Legend Cards Grid (3x2 when anchorCard + 5 slices) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
            {anchorCard ? (
              <div
                onMouseEnter={() => setHoveredIndex(null)}
                className="flex flex-col gap-1.5 rounded-xl border border-foreground/15 bg-secondary/70 p-3.5 text-left dark:border-white/15 dark:bg-white/[0.06]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {anchorCard.name}
                  </span>
                  <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-foreground dark:bg-white/10">
                    {anchorCard.badge ?? "100%"}
                  </span>
                </div>
                <p className="text-lg font-bold tracking-tight tabular-nums text-foreground">
                  {formatNumber(anchorCard.value)}
                </p>
                {anchorCard.description ? (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {anchorCard.description}
                  </p>
                ) : null}
              </div>
            ) : null}

            {data.map((segment, i) => {
              const isHidden = hiddenSegments.has(i);
              const color = SEGMENT_PALETTE[i % SEGMENT_PALETTE.length]!;
              const visibleIdx = visibleData.findIndex(
                (d) => d.originalIndex === i
              );
              const isHovered =
                hoveredIndex !== null && visibleIdx === hoveredIndex;
              const shownVal = segment.displayValue ?? segment.value;
              const pct =
                !isHidden && pctDenominator > 0
                  ? ((shownVal / pctDenominator) * 100).toFixed(1)
                  : "0.0";

              return (
                <button
                  key={segment.name}
                  type="button"
                  onClick={() => toggleSegment(i)}
                  onMouseEnter={() => {
                    if (!isHidden && visibleIdx !== -1) {
                      setHoveredIndex(visibleIdx);
                    }
                  }}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-all duration-200 cursor-pointer",
                    isHovered
                      ? "border-foreground/25 bg-accent shadow-xs -translate-y-0.5"
                      : "border-border bg-secondary/40 hover:bg-secondary/80 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]",
                    isHidden && "opacity-40"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{
                          background: useGradients
                            ? `linear-gradient(135deg, ${color.gradient[0]}, ${color.gradient[1]})`
                            : color.solid,
                        }}
                      />
                      <span className="truncate text-xs font-medium text-foreground">
                        {segment.name}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-xs font-medium tabular-nums",
                        segment.negative
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-muted-foreground"
                      )}
                    >
                      {pct}%
                    </span>
                  </div>

                  <p
                    className={cn(
                      "text-lg font-semibold tracking-tight tabular-nums",
                      segment.negative
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-foreground"
                    )}
                  >
                    {formatNumber(shownVal)}
                  </p>

                  {segment.description ? (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {segment.description}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
