"use client";

import * as React from "react";
import { Heart } from "lucide-react";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import {
  formatCompactMoney,
  type DailyTrendPoint,
  type WishlistSummaryData,
} from "./overview-types";

export function WishlistInsightsBox({
  sym,
  wishlistSummary,
  dailyTrend,
}: {
  sym: string;
  wishlistSummary?: WishlistSummaryData;
  dailyTrend: DailyTrendPoint[];
}) {
  const [tab, setTab] = React.useState<"trend" | "products">("trend");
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

  const w = size.w;
  const h = size.h;
  const maxVal = Math.max(
    1,
    ...dailyTrend.map((d) => Math.max(d.wishlists, d.purchases))
  );
  const hovered = hoveredIdx !== null ? dailyTrend[hoveredIdx] : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 rounded-xl border border-border bg-card p-[clamp(12px,3.5cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Heart className="size-4 shrink-0 text-rose-500" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Wishlist Insights
            </h2>
            <p className="truncate text-[11px] tabular-nums text-muted-foreground">
              {hovered && tab === "trend"
                ? `${hovered.date} · ${hovered.wishlists} wishlisted · ${hovered.purchases} purchases`
                : `${wishlistSummary?.periodAdds ?? 0} adds in period · ${wishlistSummary?.uniqueWishlists ?? 0} shoppers`}
            </p>
          </div>
        </div>
        <SegmentedTabs
          layoutId="overview-wishlist-tab"
          value={tab}
          onChange={setTab}
          items={[
            { value: "trend", label: "Trend" },
            { value: "products", label: "Top Saved" },
          ]}
        />
      </div>

      {/* Compact KPI Strip */}
      <div className="grid shrink-0 grid-cols-1 gap-2 text-xs tabular-nums @[280px]:grid-cols-3">
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Saved Items
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground">
            {(wishlistSummary?.totalItems ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            Potential Value
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground">
            {formatCompactMoney(wishlistSummary?.potentialRevenue ?? 0, sym)}
          </p>
        </div>
        <div className="min-w-0 rounded-lg border border-border/70 bg-secondary/35 px-2.5 py-2">
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            7d Conv.
          </p>
          <p className="mt-0.5 truncate font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            {wishlistSummary?.conversionRate7dPct ?? 0}%
          </p>
        </div>
      </div>

      {tab === "trend" ? (
        <>
          <div
            ref={setWrapEl}
            className="relative min-h-[150px] w-full flex-1 overflow-hidden [.react-grid-item_&]:min-h-0"
          >
            {dailyTrend.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                No wishlist activity in this period.
              </p>
            ) : (
              <svg
                viewBox={`0 0 ${w} ${h}`}
                width={w}
                height={h}
                className="absolute inset-0 block h-full w-full"
                role="img"
                aria-label="Daily wishlist adds and purchases chart"
              >
                <defs>
                  <linearGradient id="wishlistAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[0, 0.5, 1].map((ratio) => {
                  const baseY = h - 24;
                  const plotH = Math.max(45, h - 42);
                  const y = baseY - ratio * plotH;
                  return (
                    <g key={ratio}>
                      <line
                        x1={32}
                        y1={y}
                        x2={w - 10}
                        y2={y}
                        stroke="currentColor"
                        className="text-border"
                        strokeDasharray={ratio === 0 ? undefined : "3 3"}
                        strokeWidth={1}
                      />
                      <text
                        x={26}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-muted-foreground font-mono text-[9.5px]"
                      >
                        {Math.round(maxVal * ratio)}
                      </text>
                    </g>
                  );
                })}

                {(() => {
                  const n = dailyTrend.length;
                  const baseY = h - 24;
                  const plotH = Math.max(45, h - 42);
                  const plotLeft = 36;
                  const plotRight = w - 12;
                  const stepX = n > 1 ? (plotRight - plotLeft) / (n - 1) : 0;

                  const pts = dailyTrend.map((pt, i) => ({
                    x: n > 1 ? plotLeft + i * stepX : (plotLeft + plotRight) / 2,
                    yWl: baseY - (pt.wishlists / maxVal) * plotH,
                    yPur: baseY - (pt.purchases / maxVal) * plotH,
                    pt,
                  }));

                  const wlPath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yWl}`)
                    .join(" ");
                  const wlArea = `${wlPath} L${pts[pts.length - 1]!.x},${baseY} L${pts[0]!.x},${baseY} Z`;
                  const purPath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.yPur}`)
                    .join(" ");

                  return (
                    <>
                      <path d={wlArea} fill="url(#wishlistAreaGrad)" />
                      <path
                        d={wlPath}
                        fill="none"
                        stroke="#e11d48"
                        strokeWidth={2}
                        className="dark:stroke-rose-400"
                      />
                      <path
                        d={purPath}
                        fill="none"
                        stroke="#059669"
                        strokeWidth={1.75}
                        strokeDasharray="4 3"
                        className="dark:stroke-emerald-400"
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
                                <circle cx={p.x} cy={p.yWl} r={3.5} fill="#e11d48" />
                                <circle cx={p.x} cy={p.yPur} r={3} fill="#059669" />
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
          <div className="flex shrink-0 items-center justify-between text-[11px] text-muted-foreground">
            <span>{wishlistSummary?.periodAdds ?? 0} adds in period</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" /> Wishlists
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" /> Purchases
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5 text-xs">
          {(wishlistSummary?.topProducts ?? []).length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              No products wishlisted yet.
            </p>
          ) : (
            (wishlistSummary?.topProducts ?? []).slice(0, 4).map((item) => (
              <div
                key={item.productId}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {item.productTitle}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {formatCompactMoney(item.price, sym)} ·{" "}
                    {item.availableQty <= 0 ? (
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        Out of stock
                      </span>
                    ) : (
                      `${item.availableQty} in stock`
                    )}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                    {item.wishlistCount} saved
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">
                    {item.periodPurchases} sold
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
