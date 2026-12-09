"use client";

import * as React from "react";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import type { DailyTrendPoint } from "./overview-types";

const STAGE_SHORT_LABELS: Record<string, string> = {
  product_impression: "Impr.",
  product_view: "Views",
  wishlist_add: "Wishlist",
  cart_add: "Cart",
  checkout_start: "Checkout",
  purchase: "Purchase",
};

export function ConversionFunnelChartBox({
  funnel,
  dailyTrend,
}: {
  funnel: Array<{
    stage: string;
    loggedInCount: number;
    guestCount: number;
    totalCount: number;
  }>;
  dailyTrend: DailyTrendPoint[];
}) {
  const [funnelView, setFunnelView] = React.useState<"trend" | "funnel">("trend");
  const [funnelAudience, setFunnelAudience] = React.useState<
    "all" | "logged_in" | "guest"
  >("all");
  const [hoveredFunnelIdx, setHoveredFunnelIdx] = React.useState<number | null>(
    null
  );
  const [hoveredTrendIdx, setHoveredTrendIdx] = React.useState<number | null>(
    null
  );
  const [wrapEl, setWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ w: 640, h: 210 });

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

  const funnelW = size.w;
  const funnelH = size.h;

  const funnelRawCounts = funnel.map((step) => ({
    stage: step.stage,
    count:
      funnelAudience === "logged_in"
        ? step.loggedInCount
        : funnelAudience === "guest"
          ? step.guestCount
          : step.totalCount,
  }));

  const funnelValues = funnelRawCounts.map((step, idx) => {
    const prev = idx === 0 ? step.count : funnelRawCounts[idx - 1]!.count;
    const conv =
      idx === 0
        ? step.count > 0
          ? 100
          : 0
        : prev > 0
          ? Math.round((step.count / prev) * 100)
          : 0;
    return { ...step, conv };
  });

  const maxFunnel = Math.max(1, ...funnelValues.map((f) => f.count));
  const maxTrendViews = Math.max(1, ...dailyTrend.map((d) => d.views));

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 rounded-xl border border-border bg-card p-[clamp(12px,3cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-foreground">
            View &amp; Conversion Retention Funnel
          </h2>
          <p className="truncate text-xs tabular-nums text-muted-foreground">
            {funnelView === "trend" &&
            hoveredTrendIdx !== null &&
            dailyTrend[hoveredTrendIdx]
              ? `${dailyTrend[hoveredTrendIdx]!.date} · ${dailyTrend[hoveredTrendIdx]!.views} views · ${dailyTrend[hoveredTrendIdx]!.purchases} purchases`
              : funnelView === "funnel" &&
                  hoveredFunnelIdx !== null &&
                  funnelValues[hoveredFunnelIdx]
                ? `${funnelValues[hoveredFunnelIdx]!.stage}: ${funnelValues[hoveredFunnelIdx]!.count} (${funnelValues[hoveredFunnelIdx]!.conv}% step conv)`
                : funnelView === "trend"
                  ? "Daily product views vs. completed purchases"
                  : "Stage-by-stage storefront conversion drop-off"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            layoutId="overview-funnel-view"
            value={funnelView}
            onChange={setFunnelView}
            items={[
              { value: "trend", label: "Daily Trend" },
              { value: "funnel", label: "By Stage" },
            ]}
          />
          {funnelView === "funnel" ? (
            <SegmentedTabs
              layoutId="funnel-audience"
              value={funnelAudience}
              onChange={setFunnelAudience}
              items={[
                { value: "all", label: "All" },
                { value: "logged_in", label: "Logged-In" },
                { value: "guest", label: "Guest" },
              ]}
            />
          ) : null}
        </div>
      </div>

      <div ref={setWrapEl} className="relative min-h-[160px] w-full flex-1 overflow-hidden [.react-grid-item_&]:min-h-0">
        {funnelView === "trend" ? (
          dailyTrend.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No daily view data in this period.
            </p>
          ) : (
            <svg
              viewBox={`0 0 ${funnelW} ${funnelH}`}
              width={funnelW}
              height={funnelH}
              className="absolute inset-0 block h-full w-full"
              role="img"
              aria-label="Daily views and purchases trend graph"
            >
                <defs>
                  <linearGradient
                    id="overviewViewsGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[0, 0.5, 1].map((ratio) => {
                  const baseY = funnelH - 32;
                  const plotH = Math.max(55, funnelH - 56);
                  const y = baseY - ratio * plotH;
                  return (
                    <g key={ratio}>
                      <line
                        x1={40}
                        y1={y}
                        x2={funnelW - 12}
                        y2={y}
                        stroke="currentColor"
                        className="text-border"
                        strokeDasharray={ratio === 0 ? undefined : "3 3"}
                        strokeWidth={1}
                      />
                      <text
                        x={34}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-muted-foreground font-mono text-[10px]"
                      >
                        {Math.round(maxTrendViews * ratio)}
                      </text>
                    </g>
                  );
                })}

                {(() => {
                  const n = dailyTrend.length;
                  const baseY = funnelH - 32;
                  const plotH = Math.max(55, funnelH - 56);
                  const plotLeft = 44;
                  const plotRight = funnelW - 14;
                  const stepX = n > 1 ? (plotRight - plotLeft) / (n - 1) : 0;
                  const pts = dailyTrend.map((pt, i) => ({
                    x: n > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2,
                    yViews: baseY - (pt.views / maxTrendViews) * plotH,
                    yPurchases: baseY - (pt.purchases / maxTrendViews) * plotH,
                    pt,
                  }));

                  const linePath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yViews}`)
                    .join(" ");
                  const areaPath = `${linePath} L${pts[pts.length - 1]!.x},${baseY} L${pts[0]!.x},${baseY} Z`;
                  const purchasePath = pts
                    .map(
                      (p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yPurchases}`
                    )
                    .join(" ");

                  return (
                    <>
                      <path d={areaPath} fill="url(#overviewViewsGrad)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth={2}
                        className="dark:stroke-sky-400"
                      />
                      <path
                        d={purchasePath}
                        fill="none"
                        stroke="#059669"
                        strokeWidth={2}
                        className="dark:stroke-emerald-400"
                      />

                      {pts.map((p, i) => {
                        const showLabel =
                          i === 0 ||
                          i === n - 1 ||
                          (funnelW >= 300 && i === Math.floor(n / 2));
                        return (
                          <g
                            key={p.pt.date}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredTrendIdx(i)}
                            onMouseLeave={() => setHoveredTrendIdx(null)}
                          >
                            <rect
                              x={p.x - Math.max(6, stepX / 2)}
                              y={20}
                              width={Math.max(12, stepX)}
                              height={Math.max(60, funnelH - 40)}
                              fill="transparent"
                            />
                            {hoveredTrendIdx === i ? (
                              <>
                                <line
                                  x1={p.x}
                                  y1={24}
                                  x2={p.x}
                                  y2={baseY}
                                  stroke="currentColor"
                                  className="text-muted-foreground/40"
                                  strokeDasharray="2 2"
                                />
                                <circle cx={p.x} cy={p.yViews} r={4} fill="#0284c7" />
                                <circle
                                  cx={p.x}
                                  cy={p.yPurchases}
                                  r={3.5}
                                  fill="#059669"
                                />
                              </>
                            ) : null}
                            {showLabel ? (
                              <text
                                x={p.x}
                                y={funnelH - 12}
                                textAnchor={
                                  i === 0
                                    ? "start"
                                    : i === n - 1
                                      ? "end"
                                      : "middle"
                                }
                                className="fill-muted-foreground font-mono text-[10px]"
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
          )
        ) : (
          <svg
            viewBox={`0 0 ${funnelW} ${funnelH}`}
            width={funnelW}
            height={funnelH}
            className="absolute inset-0 block h-full w-full"
            role="img"
            aria-label="Funnel conversion stages graph"
          >
            {[0, 0.5, 1].map((ratio) => {
              const baseY = funnelH - 32;
              const plotH = Math.max(55, funnelH - 56);
              const y = baseY - ratio * plotH;
              return (
                <g key={ratio}>
                  <line
                    x1={40}
                    y1={y}
                    x2={funnelW - 12}
                    y2={y}
                    stroke="currentColor"
                    className="text-border"
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                    strokeWidth={1}
                  />
                  <text
                    x={34}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {Math.round(maxFunnel * ratio)}
                  </text>
                </g>
              );
            })}

            {funnelValues.map((step, idx) => {
              const baseY = funnelH - 32;
              const plotH = Math.max(55, funnelH - 56);
              const plotLeft = 44;
              const plotRight = funnelW - 12;
              const slotW = (plotRight - plotLeft) / Math.max(1, funnelValues.length);
              const barW = Math.min(54, Math.max(18, slotW * 0.52));
              const x = plotLeft + idx * slotW + (slotW - barW) / 2;
              const barH = Math.max(
                step.count > 0 ? 4 : 0,
                (step.count / maxFunnel) * plotH
              );
              const y = baseY - barH;
              const isHovered = hoveredFunnelIdx === idx;
              const dimmed = hoveredFunnelIdx !== null && !isHovered;

              return (
                <g
                  key={step.stage}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFunnelIdx(idx)}
                  onMouseLeave={() => setHoveredFunnelIdx(null)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    className="fill-primary transition-opacity duration-200"
                    opacity={dimmed ? 0.3 : 0.9}
                  />
                  <text
                    x={x + barW / 2}
                    y={Math.max(14, y - 6)}
                    textAnchor="middle"
                    className="fill-foreground font-mono text-[10px] font-semibold"
                  >
                    {step.count}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={funnelH - 12}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[10.5px] font-medium"
                  >
                    {STAGE_SHORT_LABELS[step.stage] ?? step.stage}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {funnelView === "trend" && dailyTrend.length > 0 ? (
        <div className="flex shrink-0 items-center justify-end gap-4 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-sky-500" /> Views
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-emerald-500" /> Purchases
          </span>
        </div>
      ) : null}
    </div>
  );
}
