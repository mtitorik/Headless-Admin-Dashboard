"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Lock,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { StatusBadge } from "@/components/admin/status-badge";

interface CommandCenterPayload {
  store: {
    storeName: string;
    currencyCode: string;
    currencySymbol: string;
    stockReservationMinutes: number;
  };
  analytics: {
    periodDays: number;
    profitability: {
      orderCount: number;
      rtoCount: number;
      grossRevenue: string;
      discounts: string;
      coinRedemptionValue: string;
      netRevenue: string;
      cogs: string;
      deliveryLoss: string;
      adSpend: string;
      netProfit: string;
      netMarginPct: number;
    };
    funnel: Array<{
      stage: string;
      loggedInCount: number;
      guestCount: number;
      totalCount: number;
      stepConversionPct: number;
      dropOffPct: number;
    }>;
    topProducts?: Array<{
      productId: string;
      productTitle: string;
      unitsSold: number;
      revenue: number;
      profit: number;
      views: number;
    }>;
    topCategories?: Array<{
      categoryId: string;
      categoryName: string;
      orderCount: number;
      revenue: number;
    }>;
  };
  operations: {
    activeStockLocks: number;
    unbookedOrders: number;
    pendingRto: number;
    pendingReturns: number;
    lowStockVariants: number;
    actionRequiredTotal: number;
  };
  health: {
    deliverySuccessPct: number;
    rtoRatePct: number;
    repeatBuyerPct: number;
  };
}

export default function AdminCommandCenterPage() {
  const [days, setDays] = React.useState<"1" | "7" | "30" | "90">("30");
  const [funnelAudience, setFunnelAudience] = React.useState<
    "all" | "logged_in" | "guest"
  >("all");
  const [data, setData] = React.useState<CommandCenterPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminFetch<CommandCenterPayload>(`/api/admin/command-center?days=${days}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load command center"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  const sym = data?.store.currencySymbol ?? "৳";
  const p = data?.analytics.profitability;
  const ops = data?.operations;
  const health = data?.health;

  const revenueNum = Number(p?.netRevenue ?? 0);
  const cogsNum = Number(p?.cogs ?? 0);
  const delLossNum = Number(p?.deliveryLoss ?? 0);
  const adSpendNum = Number(p?.adSpend ?? 0);
  const netProfitNum = Number(p?.netProfit ?? 0);
  const chartMax = Math.max(
    1,
    revenueNum,
    cogsNum,
    delLossNum,
    adSpendNum,
    Math.abs(netProfitNum)
  );

  const funnelRawCounts = (data?.analytics.funnel ?? []).map((step) => ({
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
          ? Math.round((step.count / prev) * 1000) / 10
          : 0;
    return { ...step, conv };
  });
  const maxFunnel = Math.max(1, ...funnelValues.map((f) => f.count));

  return (
    <div className="space-y-5">
      {/* Top Control Strip */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <SegmentedTabs
          layoutId="command-center-range"
          value={days}
          onChange={setDays}
          items={[
            { value: "1", label: "Today" },
            { value: "7", label: "7D" },
            { value: "30", label: "30D" },
            { value: "90", label: "90D" },
          ]}
        />
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Row 1: 4 Primary KPI Bento Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiBentoCard
          highlight
          icon={TrendingUp}
          label="True Net Profit"
          value={loading ? "—" : `${sym}${p?.netProfit ?? "0.00"}`}
          delta={p ? `${p.netMarginPct}% margin` : undefined}
          deltaTone={netProfitNum >= 0 ? "positive" : "negative"}
          subtext={
            p
              ? `After ${sym}${p.cogs} product cost & ${sym}${p.adSpend} ads`
              : "Sales − Product Cost − Shipping Loss − Ads"
          }
        />

        <KpiBentoCard
          icon={ShoppingBag}
          label="Net Revenue & Orders"
          value={loading ? "—" : `${sym}${p?.netRevenue ?? "0.00"}`}
          delta={p ? `${p.orderCount} orders` : undefined}
          deltaTone="neutral"
          subtext={
            p
              ? `Gross ${sym}${p.grossRevenue} · ${p.rtoCount} RTO`
              : "Confirmed & delivered order volume"
          }
        />

        <KpiBentoCard
          icon={Lock}
          label="Active Stock Locks"
          value={loading ? "—" : (ops?.activeStockLocks ?? 0)}
          delta={
            data ? `${data.store.stockReservationMinutes}m timer` : undefined
          }
          deltaTone={
            (ops?.activeStockLocks ?? 0) > 0 ? "warning" : "neutral"
          }
          subtext="Items currently held in checkout reservations"
        />

        <KpiBentoCard
          icon={AlertCircle}
          label="Action Required"
          value={loading ? "—" : (ops?.actionRequiredTotal ?? 0)}
          delta={
            (ops?.actionRequiredTotal ?? 0) > 0 ? "Needs review" : "All clear"
          }
          deltaTone={
            (ops?.actionRequiredTotal ?? 0) > 0 ? "warning" : "positive"
          }
          subtext={`${ops?.unbookedOrders ?? 0} unbooked · ${ops?.pendingRto ?? 0} RTO · ${ops?.pendingReturns ?? 0} returns`}
        />
      </div>

      {/* Row 2: 12-Col Split (8 Cols Financial Breakdown + 4 Cols Fulfillment Health) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Revenue vs. Net Profit Breakdown
              </h2>
              <p className="text-xs text-muted-foreground">
                Live financial waterfall from snapshotted product costs, shipping losses, and ad spend
              </p>
            </div>
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Full Analytics <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="space-y-3.5">
            {[
              {
                label: "Net Revenue",
                val: revenueNum,
                formatted: `${sym}${p?.netRevenue ?? "0.00"}`,
                bar: "bg-foreground",
              },
              {
                label: "Product Cost",
                val: cogsNum,
                formatted: `-${sym}${p?.cogs ?? "0.00"}`,
                bar: "bg-slate-400",
              },
              {
                label: "Shipping Loss (Subsidy + RTO)",
                val: delLossNum,
                formatted: `-${sym}${p?.deliveryLoss ?? "0.00"}`,
                bar: "bg-amber-500",
              },
              {
                label: "Marketing & Ads",
                val: adSpendNum,
                formatted: `-${sym}${p?.adSpend ?? "0.00"}`,
                bar: "bg-sky-500",
              },
              {
                label: "Net Profit",
                val: Math.abs(netProfitNum),
                formatted: `${sym}${p?.netProfit ?? "0.00"}`,
                bar: netProfitNum >= 0 ? "bg-emerald-600" : "bg-rose-600",
              },
            ].map((row) => {
              const pct = Math.min(100, Math.round((row.val / chartMax) * 100));
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      {row.label}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {row.formatted}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.bar}`}
                      style={{ width: `${Math.max(row.val > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Fulfillment &amp; Retention Health
            </h2>
            <p className="text-xs text-muted-foreground">
              Courier delivery success, RTO risk, and repeat phone buyers
            </p>
          </div>

          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative flex size-32 items-center justify-center rounded-full border-[10px] border-secondary">
              <div className="text-center">
                <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {health?.deliverySuccessPct ?? 100}%
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Delivery Rate
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
              <span className="text-muted-foreground">Delivery Success</span>
              <StatusBadge
                status="delivered"
                label={`${health?.deliverySuccessPct ?? 100}%`}
              />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
              <span className="text-muted-foreground">RTO Return Rate</span>
              <StatusBadge
                status={(health?.rtoRatePct ?? 0) > 15 ? "rto" : "in_stock"}
                label={`${health?.rtoRatePct ?? 0}%`}
              />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
              <span className="text-muted-foreground">Repeat Phone Buyers</span>
              <StatusBadge
                status="confirmed"
                label={`${health?.repeatBuyerPct ?? 0}%`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: 12-Col Split (7 Cols Funnel + 5 Cols Priority Operations Queue) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Product Conversion Funnel
              </h2>
              <p className="text-xs text-muted-foreground">
                Bot-filtered, 30-minute deduplicated storefront events
              </p>
            </div>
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
          </div>

          <div className="space-y-3 text-xs">
            {funnelValues.map((step) => {
              const pct = Math.round((step.count / maxFunnel) * 100);
              return (
                <div key={step.stage} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-foreground">
                      {step.stage}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      <strong className="text-foreground">{step.count}</strong>{" "}
                      ({step.conv}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Priority Operations Queue
            </h2>
            <p className="text-xs text-muted-foreground">
              1-click jumps to resolve pending warehouse &amp; support tasks
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              {
                label: "Confirmed orders ready for 1-click courier booking",
                count: ops?.unbookedOrders ?? 0,
                href: "/admin/orders?status=confirmed",
                tone: (ops?.unbookedOrders ?? 0) > 0 ? "info" : "neutral",
              },
              {
                label: "RTO orders awaiting manual restock inspection",
                count: ops?.pendingRto ?? 0,
                href: "/admin/orders?status=pending_restock_inspection",
                tone: (ops?.pendingRto ?? 0) > 0 ? "warning" : "neutral",
              },
              {
                label: "Customer return / exchange proofs pending review",
                count: ops?.pendingReturns ?? 0,
                href: "/admin/returns",
                tone: (ops?.pendingReturns ?? 0) > 0 ? "warning" : "neutral",
              },
              {
                label: "Variants at or below low-stock threshold",
                count: ops?.lowStockVariants ?? 0,
                href: "/admin/catalog?tab=products",
                tone: (ops?.lowStockVariants ?? 0) > 0 ? "danger" : "neutral",
              },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-secondary/40 px-3.5 py-3 transition-colors hover:bg-secondary"
              >
                <span className="font-medium text-foreground">{item.label}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge
                    status={item.tone}
                    tone={item.tone as "info" | "warning" | "danger" | "neutral"}
                    label={String(item.count)}
                  />
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
      {/* Row 4: Compact Top Performers Strip */}
      {data?.analytics.topProducts?.length || data?.analytics.topCategories?.length ? (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Top Performers ({days === "1" ? "Today" : `Last ${days} Days`})
            </h2>
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Full Leaderboard <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            {(() => {
              const prods = data.analytics.topProducts ?? [];
              const mostSold = [...prods].sort((a, b) => b.unitsSold - a.unitsSold)[0];
              const highestProfit = [...prods].sort((a, b) => b.profit - a.profit)[0];
              const topCat = [...(data.analytics.topCategories ?? [])].sort(
                (a, b) => b.revenue - a.revenue
              )[0];
              return (
                <>
                  <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                    <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                      Most Sold Product
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-foreground">
                      {mostSold?.productTitle ?? "—"}
                    </p>
                    <p className="mt-0.5 tabular-nums text-muted-foreground">
                      {mostSold ? `${mostSold.unitsSold} units sold` : "No sales yet"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                    <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                      Highest Profit Product
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-foreground">
                      {highestProfit?.productTitle ?? "—"}
                    </p>
                    <p className="mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-300">
                      {highestProfit
                        ? `${sym}${highestProfit.profit.toLocaleString("en-US", { maximumFractionDigits: 0 })} profit`
                        : "No profit yet"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                    <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                      Top Category
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-foreground">
                      {topCat?.categoryName ?? "—"}
                    </p>
                    <p className="mt-0.5 tabular-nums text-muted-foreground">
                      {topCat
                        ? `${sym}${topCat.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })} · ${topCat.orderCount} orders`
                        : "No orders yet"}
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}
    </div>
  );
}
