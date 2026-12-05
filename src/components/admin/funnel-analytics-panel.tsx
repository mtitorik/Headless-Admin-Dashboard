"use client";

import * as React from "react";
import { motion } from "motion/react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { cn } from "@/lib/utils";

export interface FunnelStageDatum {
  stage: string;
  loggedInCount: number;
  guestCount: number;
  totalCount: number;
  stepConversionPct: number;
  dropOffPct: number;
}

export interface AttributedWindowDatum {
  intentStage: string;
  intentActors: number;
  converted7d: number;
  converted30d: number;
  rate7dPct: number;
  rate30dPct: number;
}

export interface DailyTrendDatum {
  date: string;
  impressions: number;
  views: number;
  wishlists: number;
  cartAdds: number;
  checkoutStarts: number;
  purchases: number;
  loggedInEvents: number;
  guestEvents: number;
}

type TrendMetricKey =
  | "views"
  | "wishlists"
  | "cartAdds"
  | "checkoutStarts"
  | "purchases";

const TREND_METRICS: Array<{
  key: TrendMetricKey;
  label: string;
  color: string;
}> = [
  { key: "views", label: "Views", color: "#6366F1" },
  { key: "wishlists", label: "Wishlist", color: "#EC4899" },
  { key: "cartAdds", label: "Cart", color: "#0EA5E9" },
  { key: "checkoutStarts", label: "Checkout", color: "#F59E0B" },
  { key: "purchases", label: "Purchases", color: "#22C55E" },
];

const SHORT_STAGE_LABELS: Record<string, string> = {
  product_impression: "Impression",
  product_view: "View",
  wishlist_add: "Wishlist",
  cart_add: "Cart",
  checkout_start: "Checkout",
  purchase: "Purchase",
};

function shortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function FunnelAnalyticsPanel({
  funnel,
  attributedWindows,
  dailyTrend,
}: {
  funnel: FunnelStageDatum[];
  attributedWindows: AttributedWindowDatum[];
  dailyTrend: DailyTrendDatum[];
}) {
  const uid = React.useId().replace(/:/g, "");
  const [graphView, setGraphView] = React.useState<"daily" | "funnel">("daily");
  const [rawView, setRawView] = React.useState<"daily" | "stage">("daily");
  const [sortOrder, setSortOrder] = React.useState<"desc" | "asc">("desc");
  const [activeMetrics, setActiveMetrics] = React.useState<Set<TrendMetricKey>>(
    () => new Set<TrendMetricKey>(["views", "cartAdds", "purchases"])
  );
  const [hoveredDayIdx, setHoveredDayIdx] = React.useState<number | null>(null);
  const [hoveredStageIdx, setHoveredStageIdx] = React.useState<number | null>(
    null
  );

  const attrMap = React.useMemo(
    () => new Map(attributedWindows.map((w) => [w.intentStage, w])),
    [attributedWindows]
  );

  function toggleMetric(key: TrendMetricKey) {
    setActiveMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  // --- Daily Trend SVG Geometry ---
  const chartW = 640;
  const chartH = 260;
  const padL = 36;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const visibleSeries = TREND_METRICS.filter((m) => activeMetrics.has(m.key));

  const maxDailyVal = React.useMemo(() => {
    let m = 1;
    for (const row of dailyTrend) {
      for (const s of visibleSeries) {
        if (row[s.key] > m) m = row[s.key];
      }
    }
    return m;
  }, [dailyTrend, visibleSeries]);

  const xForIndex = (idx: number, count: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW;

  const yForValue = (val: number, maxVal: number) =>
    padT + plotH - (val / Math.max(1, maxVal)) * plotH;

  function buildPolylinePoints(key: TrendMetricKey): string {
    return dailyTrend
      .map(
        (d, i) =>
          `${xForIndex(i, dailyTrend.length).toFixed(1)},${yForValue(d[key], maxDailyVal).toFixed(1)}`
      )
      .join(" ");
  }

  function buildAreaPath(key: TrendMetricKey): string {
    if (dailyTrend.length === 0) return "";
    const pts = dailyTrend.map((d, i) => ({
      x: xForIndex(i, dailyTrend.length),
      y: yForValue(d[key], maxDailyVal),
    }));
    const baseline = padT + plotH;
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    const linePart = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    return `${linePart} L ${last.x.toFixed(1)} ${baseline.toFixed(1)} L ${first.x.toFixed(1)} ${baseline.toFixed(1)} Z`;
  }

  // --- Funnel Vertical Stacked Bar Geometry ---
  const maxFunnelVal = Math.max(1, ...funnel.map((f) => f.totalCount));

  // --- Sorted Daily Raw Rows with Day-over-Day Improvement ---
  const dailyRowsWithDelta = React.useMemo(() => {
    const chronological = dailyTrend.map((row, idx) => {
      const prev = idx > 0 ? dailyTrend[idx - 1] : null;
      const viewDelta = prev ? row.views - prev.views : 0;
      const purchaseDelta = prev ? row.purchases - prev.purchases : 0;
      return { ...row, viewDelta, purchaseDelta };
    });
    const nonZeroOrRecent = chronological.filter(
      (r, idx) =>
        r.impressions > 0 ||
        r.views > 0 ||
        r.cartAdds > 0 ||
        r.purchases > 0 ||
        idx >= chronological.length - 7
    );
    return sortOrder === "desc"
      ? [...nonZeroOrRecent].reverse()
      : nonZeroOrRecent;
  }, [dailyTrend, sortOrder]);

  const hoveredDay =
    hoveredDayIdx !== null ? dailyTrend[hoveredDayIdx] ?? null : null;
  const prevHoveredDay =
    hoveredDayIdx !== null && hoveredDayIdx > 0
      ? dailyTrend[hoveredDayIdx - 1] ?? null
      : null;

  const hoveredStage =
    hoveredStageIdx !== null ? funnel[hoveredStageIdx] ?? null : null;
  const hoveredStageAttr = hoveredStage
    ? attrMap.get(hoveredStage.stage) ?? null
    : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT BOX: Interactive Graph Card (Daily Improvement + Funnel & 7d/30d Attribution) */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {graphView === "daily"
                ? "Daily Funnel Improvement Trend"
                : "Funnel & 7d / 30d Attributed Conversion"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {graphView === "daily"
                ? "Track day-by-day progression across funnel metrics · hover any day for deltas"
                : "Logged-in vs. guest volume with 7-day & 30-day attributed conversion overlay"}
            </p>
          </div>

          <SegmentedTabs
            layoutId="funnel-graph-view"
            value={graphView}
            onChange={setGraphView}
            items={[
              { value: "daily", label: "By Day (Trend)" },
              { value: "funnel", label: "Funnel & 7d/30d" },
            ]}
          />
        </div>

        {graphView === "daily" ? (
          <>
            {/* Interactive Metric Series Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {TREND_METRICS.map((m) => {
                const active = activeMetrics.has(m.key);
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleMetric(m.key)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                      active
                        ? "border-border bg-secondary text-foreground dark:bg-white/[0.08]"
                        : "border-transparent bg-secondary/40 text-muted-foreground opacity-55 hover:opacity-85"
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: m.color }}
                    />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Smooth Multi-Series SVG Area/Line Graph */}
            <div className="relative w-full">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-[260px] w-full overflow-visible"
                onMouseLeave={() => setHoveredDayIdx(null)}
              >
                <defs>
                  {TREND_METRICS.map((m) => (
                    <linearGradient
                      key={m.key}
                      id={`trend-fill-${uid}-${m.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={m.color} stopOpacity="0.26" />
                      <stop offset="100%" stopColor={m.color} stopOpacity="0.0" />
                    </linearGradient>
                  ))}
                </defs>

                {/* Horizontal Grid Lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + plotH * (1 - t);
                  const val = Math.round(maxDailyVal * t);
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="currentColor"
                        strokeDasharray="3 4"
                        className="text-border"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-muted-foreground text-[10px] tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Area Fills + Crisp Strokes */}
                {visibleSeries.map((s) => (
                  <g key={s.key}>
                    <path
                      d={buildAreaPath(s.key)}
                      fill={`url(#trend-fill-${uid}-${s.key})`}
                    />
                    <motion.polyline
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolylinePoints(s.key)}
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </g>
                ))}

                {/* Hover Crosshair & Dots */}
                {hoveredDayIdx !== null && hoveredDay ? (
                  <g>
                    <line
                      x1={xForIndex(hoveredDayIdx, dailyTrend.length)}
                      y1={padT}
                      x2={xForIndex(hoveredDayIdx, dailyTrend.length)}
                      y2={padT + plotH}
                      stroke="currentColor"
                      strokeWidth="1"
                      className="text-foreground/30"
                    />
                    {visibleSeries.map((s) => (
                      <circle
                        key={s.key}
                        cx={xForIndex(hoveredDayIdx, dailyTrend.length)}
                        cy={yForValue(hoveredDay[s.key], maxDailyVal)}
                        r="4"
                        fill={s.color}
                        stroke="var(--bg-card)"
                        strokeWidth="2"
                      />
                    ))}
                  </g>
                ) : null}

                {/* X-Axis Labels (sample up to 6 ticks) */}
                {dailyTrend.map((d, i) => {
                  const step = Math.max(1, Math.ceil(dailyTrend.length / 6));
                  if (i % step !== 0 && i !== dailyTrend.length - 1) return null;
                  return (
                    <text
                      key={d.date}
                      x={xForIndex(i, dailyTrend.length)}
                      y={chartH - 8}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[10px] tabular-nums"
                    >
                      {shortDate(d.date)}
                    </text>
                  );
                })}

                {/* Invisible Hover Hit Columns */}
                {dailyTrend.map((d, i) => {
                  const colW = plotW / Math.max(1, dailyTrend.length);
                  const x = xForIndex(i, dailyTrend.length) - colW / 2;
                  return (
                    <rect
                      key={`hit-${d.date}`}
                      x={Math.max(padL, x)}
                      y={padT}
                      width={Math.max(8, colW)}
                      height={plotH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredDayIdx(i)}
                    />
                  );
                })}
              </svg>

              {/* Inline Hover Readout Strip */}
              <div className="mt-2 flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 text-xs">
                {hoveredDay ? (
                  <>
                    <span className="font-mono font-semibold text-foreground">
                      {shortDate(hoveredDay.date)} ({hoveredDay.date})
                    </span>
                    <div className="flex flex-wrap items-center gap-3 tabular-nums">
                      {visibleSeries.map((s) => {
                        const val = hoveredDay[s.key];
                        const diff = prevHoveredDay
                          ? val - prevHoveredDay[s.key]
                          : 0;
                        return (
                          <span key={s.key} className="inline-flex items-center gap-1">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="text-muted-foreground">{s.label}:</span>
                            <strong className="text-foreground">{val}</strong>
                            {diff !== 0 ? (
                              <span
                                className={
                                  diff > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }
                              >
                                ({diff > 0 ? `+${diff}` : diff})
                              </span>
                            ) : null}
                          </span>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    Hover over any day on the graph to inspect exact counts and day-over-day improvement.
                  </span>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Legend for Funnel & Attribution Bar Graph */}
            <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-indigo-500" /> Logged-In Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-sky-400" /> Guest Sessions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  7d / 30d
                </span>
                Attributed Conversion Window
              </span>
            </div>

            {/* Interactive Stacked Bar Funnel Chart */}
            <div className="grid grid-cols-6 items-end gap-2.5 pt-4 sm:gap-4">
              {funnel.map((step, i) => {
                const totalPct = Math.max(
                  6,
                  Math.round((step.totalCount / maxFunnelVal) * 100)
                );
                const loggedPct =
                  step.totalCount > 0
                    ? Math.round((step.loggedInCount / step.totalCount) * 100)
                    : 0;
                const guestPct = 100 - loggedPct;
                const attr = attrMap.get(step.stage);
                const isHovered = hoveredStageIdx === i;

                return (
                  <div
                    key={step.stage}
                    onMouseEnter={() => setHoveredStageIdx(i)}
                    onMouseLeave={() => setHoveredStageIdx(null)}
                    className="flex flex-col items-center gap-2 cursor-pointer"
                  >
                    <div className="flex flex-col items-center gap-0.5 text-center">
                      <span className="text-xs font-semibold tabular-nums text-foreground">
                        {step.totalCount}
                      </span>
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {step.stepConversionPct}%
                      </span>
                    </div>

                    <div className="flex h-[180px] w-full items-end justify-center rounded-xl bg-secondary/40 p-1.5">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${totalPct}%` }}
                        transition={{
                          duration: 0.5,
                          delay: i * 0.05,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className={cn(
                          "flex w-full max-w-[44px] flex-col overflow-hidden rounded-lg transition-opacity",
                          hoveredStageIdx !== null && !isHovered && "opacity-40"
                        )}
                      >
                        <div
                          className="w-full bg-sky-400"
                          style={{ height: `${guestPct}%` }}
                        />
                        <div
                          className="w-full bg-indigo-500"
                          style={{ height: `${loggedPct}%` }}
                        />
                      </motion.div>
                    </div>

                    <div className="flex flex-col items-center gap-1 text-center">
                      <span className="text-[11px] font-medium text-foreground">
                        {SHORT_STAGE_LABELS[step.stage] ?? step.stage}
                      </span>
                      {attr ? (
                        <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {attr.rate7dPct}% / {attr.rate30dPct}%
                        </span>
                      ) : (
                        <span className="h-[18px]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hover Detail Strip Including 7d/30d Attribution */}
            <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 text-xs">
              {hoveredStage ? (
                <>
                  <span className="font-mono font-semibold text-foreground">
                    {hoveredStage.stage}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums text-muted-foreground">
                    <span>
                      User:{" "}
                      <strong className="text-foreground">
                        {hoveredStage.loggedInCount}
                      </strong>
                    </span>
                    <span>
                      Guest:{" "}
                      <strong className="text-foreground">
                        {hoveredStage.guestCount}
                      </strong>
                    </span>
                    <span>
                      Drop-off:{" "}
                      <strong className="text-rose-600 dark:text-rose-400">
                        {hoveredStage.dropOffPct}%
                      </strong>
                    </span>
                    {hoveredStageAttr ? (
                      <span className="text-emerald-700 dark:text-emerald-300">
                        7d Conv: <strong>{hoveredStageAttr.converted7d}</strong> (
                        {hoveredStageAttr.rate7dPct}%) · 30d:{" "}
                        <strong>{hoveredStageAttr.converted30d}</strong> (
                        {hoveredStageAttr.rate30dPct}%)
                      </span>
                    ) : null}
                  </div>
                </>
              ) : (
                <span className="text-muted-foreground">
                  Hover any funnel bar to inspect Logged-In vs. Guest split, drop-off, and 7d/30d attributed conversions.
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* RIGHT BOX: Separate Raw Data Table (No Graph) */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Raw Funnel Data
            </h2>
            <p className="text-xs text-muted-foreground">
              Exact numbers without visuals
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SegmentedTabs
              layoutId="raw-data-view"
              value={rawView}
              onChange={setRawView}
              items={[
                { value: "daily", label: "By Day" },
                { value: "stage", label: "By Stage" },
              ]}
            />
            {rawView === "daily" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                onClick={() =>
                  setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
                }
              >
                <ArrowUpDown className="size-3" />
                {sortOrder === "desc" ? "Newest" : "Oldest"}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="max-h-[380px] flex-1 overflow-auto">
          {rawView === "daily" ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-border bg-secondary/80 text-muted-foreground backdrop-blur-xs">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Day</th>
                  <th className="px-3 py-2.5 text-right font-medium">Views</th>
                  <th className="px-3 py-2.5 text-right font-medium">Cart</th>
                  <th className="px-3 py-2.5 text-right font-medium">Orders</th>
                  <th className="px-4 py-2.5 text-right font-medium">Δ Views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 tabular-nums">
                {dailyRowsWithDelta.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-muted-foreground"
                    >
                      No daily events recorded yet.
                    </td>
                  </tr>
                ) : (
                  dailyRowsWithDelta.map((row) => (
                    <tr
                      key={row.date}
                      className="transition-colors hover:bg-secondary/40"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] font-medium text-foreground">
                        {shortDate(row.date)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-foreground">
                        {row.views}
                      </td>
                      <td className="px-3 py-2.5 text-right text-foreground">
                        {row.cartAdds}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-foreground">
                        {row.purchases}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.viewDelta > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300">
                            <ArrowUp className="size-3" />+{row.viewDelta}
                          </span>
                        ) : row.viewDelta < 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                            <ArrowDown className="size-3" />
                            {row.viewDelta}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-border bg-secondary/80 text-muted-foreground backdrop-blur-xs">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Stage</th>
                  <th className="px-2.5 py-2.5 text-right font-medium">Total</th>
                  <th className="px-2.5 py-2.5 text-right font-medium">U / G</th>
                  <th className="px-2.5 py-2.5 text-right font-medium">Conv</th>
                  <th className="px-4 py-2.5 text-right font-medium">7d / 30d</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 tabular-nums">
                {funnel.map((step) => {
                  const attr = attrMap.get(step.stage);
                  return (
                    <tr
                      key={step.stage}
                      className="transition-colors hover:bg-secondary/40"
                    >
                      <td className="px-4 py-2.5 font-mono text-[11.5px] font-medium text-foreground">
                        {SHORT_STAGE_LABELS[step.stage] ?? step.stage}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-semibold text-foreground">
                        {step.totalCount}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-muted-foreground">
                        {step.loggedInCount}/{step.guestCount}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-foreground">
                        {step.stepConversionPct}%
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 dark:text-emerald-300">
                        {attr ? `${attr.rate7dPct}% / ${attr.rate30dPct}%` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
