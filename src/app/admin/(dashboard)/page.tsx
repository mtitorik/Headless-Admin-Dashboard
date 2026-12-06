"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  LayoutGrid,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  Truck,
} from "lucide-react";
import {
  GridLayout,
  useContainerWidth,
  verticalCompactor,
  type Layout,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { adminFetch } from "@/lib/admin-client";
import type {
  DashboardDensity,
  DashboardLayoutPreference,
  DashboardTrendDays,
} from "@/db/schema";
import {
  DASHBOARD_COLS,
  DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_LAYOUT,
  mergeDashboardLayout,
} from "@/lib/dashboard-layout";
import { AnimatedCollapse } from "@/components/admin/animated-collapse";
import { DashboardWidgetShell } from "@/components/admin/dashboard-widget-shell";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";

interface AttentionItem {
  id: string;
  severity: "critical" | "high" | "medium";
  title: string;
  detail: string;
  count: number;
  actionLabel: string;
  href: string;
}

interface DailyTrendPoint {
  date: string;
  impressions: number;
  views: number;
  wishlists: number;
  cartAdds: number;
  checkoutStarts: number;
  purchases: number;
}

interface CommandCenterPayload {
  generatedAt?: string;
  store: {
    storeName: string;
    currencyCode: string;
    currencySymbol: string;
    stockReservationMinutes: number;
  };
  attentionItems?: AttentionItem[];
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
    dailyTrend?: DailyTrendPoint[];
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
    pendingReviews?: number;
    outOfStockVariants?: number;
    lowStockVariants: number;
    actionRequiredTotal: number;
  };
  health: {
    deliverySuccessPct: number;
    rtoRatePct: number;
    repeatBuyerPct: number;
  };
  kpiDailyTrends?: Array<{
    date: string;
    sales: number;
    profit: number;
    views: number;
    deliveryRate: number;
  }>;
}

function formatCompactMoney(val: number, sym: string): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${sym}${Math.round(abs)}`;
}

const STAGE_SHORT_LABELS: Record<string, string> = {
  product_impression: "Impr.",
  product_view: "Views",
  wishlist_add: "Wishlist",
  cart_add: "Cart",
  checkout_start: "Checkout",
  purchase: "Purchase",
};

export default function AdminCommandCenterPage() {
  const [days, setDays] = React.useState<"1" | "7" | "30" | "90">("30");
  const [funnelView, setFunnelView] = React.useState<"trend" | "funnel">("trend");
  const [funnelAudience, setFunnelAudience] = React.useState<
    "all" | "logged_in" | "guest"
  >("all");
  const [hoveredBarIdx, setHoveredBarIdx] = React.useState<number | null>(null);
  const [hoveredFunnelIdx, setHoveredFunnelIdx] = React.useState<number | null>(
    null
  );
  const [hoveredTrendIdx, setHoveredTrendIdx] = React.useState<number | null>(
    null
  );

  // Measure chart containers dynamically (including after hide/show or resize)
  const [profitWrapEl, setProfitWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [funnelWrapEl, setFunnelWrapEl] = React.useState<HTMLDivElement | null>(null);
  const [profitSize, setProfitSize] = React.useState({ w: 760, h: 220 });
  const [funnelSize, setFunnelSize] = React.useState({ w: 640, h: 210 });
  const profitW = profitSize.w;
  const profitH = profitSize.h;
  const funnelW = funnelSize.w;
  const funnelH = funnelSize.h;

  React.useEffect(() => {
    if (!profitWrapEl) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 140 && h > 90) setProfitSize({ w, h });
    });
    ro.observe(profitWrapEl);
    return () => ro.disconnect();
  }, [profitWrapEl]);

  React.useEffect(() => {
    if (!funnelWrapEl) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 140 && h > 90) setFunnelSize({ w, h });
    });
    ro.observe(funnelWrapEl);
    return () => ro.disconnect();
  }, [funnelWrapEl]);

  const [data, setData] = React.useState<CommandCenterPayload | null>(null);
  const [healthSnap, setHealthSnap] = React.useState<{
    overallStatus: "healthy" | "degraded" | "incident";
    activeVisitors: { total: number; bySurface: { admin: number; storefront: number } };
    performance: { avgDomLoadMs: number; avgLcpMs: number };
    crashes: { openCount: number };
    infrastructure: { dbLatencyMs: number };
  } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const [layoutPref, setLayoutPref] = React.useState<DashboardLayoutPreference>(
    DEFAULT_DASHBOARD_LAYOUT
  );
  const [customizing, setCustomizing] = React.useState(false);
  const saveTimerRef = React.useRef<number | null>(null);
  const { width: gridWidth, containerRef: gridContainerRef, mounted: gridMounted } =
    useContainerWidth();

  React.useEffect(() => {
    adminFetch<{ layout: DashboardLayoutPreference }>("/api/admin/dashboard-layout")
      .then((res) => {
        if (res?.layout) setLayoutPref(mergeDashboardLayout(res.layout));
      })
      .catch(() => {});
  }, []);

  const persistLayout = React.useCallback((next: DashboardLayoutPreference) => {
    setLayoutPref(next);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void adminFetch("/api/admin/dashboard-layout", {
        method: "PUT",
        body: JSON.stringify(next),
      }).catch(() => {});
    }, 250);
  }, []);

  function updateWidget(
    id: string,
    patch: Partial<{
      x: number;
      y: number;
      w: number;
      h: number;
      pinned: boolean;
      hidden: boolean;
    }>
  ) {
    persistLayout({
      ...layoutPref,
      widgets: layoutPref.widgets.map((w) => {
        if (w.id !== id) return w;
        const nextPinned = patch.pinned ?? w.pinned;
        return {
          ...w,
          ...patch,
          y: patch.pinned === true ? 0 : (patch.y ?? w.y),
          pinned: nextPinned,
        };
      }),
    });
  }

  function syncFromRgl(nextLayout: Layout) {
    const byId = new Map(nextLayout.map((item) => [item.i, item]));
    persistLayout({
      ...layoutPref,
      widgets: layoutPref.widgets.map((w) => {
        const item = byId.get(w.id);
        if (!item) return w;
        return { ...w, x: item.x, y: item.y, w: item.w, h: item.h };
      }),
    });
  }

  function setDensity(density: DashboardDensity) {
    persistLayout({ ...layoutPref, density });
  }

  function setTrendDays(trendDays: DashboardTrendDays) {
    persistLayout({ ...layoutPref, trendDays });
  }

  async function resetLayout() {
    setLayoutPref(DEFAULT_DASHBOARD_LAYOUT);
    try {
      const res = await adminFetch<{ layout: DashboardLayoutPreference }>(
        "/api/admin/dashboard-layout",
        { method: "DELETE" }
      );
      if (res?.layout) setLayoutPref(mergeDashboardLayout(res.layout));
    } catch {
      // keep local default
    }
  }

  const fetchData = React.useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const [res, hRes] = await Promise.all([
          adminFetch<CommandCenterPayload>(
            `/api/admin/command-center?days=${days}`
          ),
          adminFetch<{
            overallStatus: "healthy" | "degraded" | "incident";
            activeVisitors: { total: number; bySurface: { admin: number; storefront: number } };
            performance: { avgDomLoadMs: number; avgLcpMs: number };
            crashes: { openCount: number };
            infrastructure: { dbLatencyMs: number };
          }>("/api/admin/health?ping=0&range=24h").catch(() => null),
        ]);
        setData(res);
        if (hRes) setHealthSnap(hRes);
        setLastUpdated(new Date());
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : "Failed to load overview"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [days]
  );

  React.useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  React.useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchData(true);
      }
    }, 30_000);

    function onFocus() {
      void fetchData(true);
    }
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchData]);

  const sym = data?.store.currencySymbol ?? "৳";
  const p = data?.analytics.profitability;
  const health = data?.health;
  const attentionItems = data?.attentionItems ?? [];
  const dailyTrend = data?.analytics.dailyTrend ?? [];

  const grossSalesNum = Number(p?.grossRevenue ?? 0);
  const cogsNum = Number(p?.cogs ?? 0);
  const delLossNum = Number(p?.deliveryLoss ?? 0);
  const adSpendNum = Number(p?.adSpend ?? 0);
  const discountsNum =
    Number(p?.discounts ?? 0) + Number(p?.coinRedemptionValue ?? 0);
  const netProfitNum = Number(p?.netProfit ?? 0);

  const profitBars = [
    {
      label: "Total Sales",
      short: "Sales",
      val: grossSalesNum,
      display: `${sym}${grossSalesNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#18181b",
      darkColor: "#f3f4f6",
    },
    {
      label: "Product Cost",
      short: "Product",
      val: cogsNum,
      display: `-${sym}${cogsNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#64748b",
      darkColor: "#94a3b8",
    },
    {
      label: "Marketing & Ads",
      short: "Ads",
      val: adSpendNum,
      display: `-${sym}${adSpendNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#0284c7",
      darkColor: "#38bdf8",
    },
    {
      label: "Shipping Loss",
      short: "Shipping",
      val: delLossNum,
      display: `-${sym}${delLossNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#d97706",
      darkColor: "#fbbf24",
    },
    {
      label: "Discounts & Coins",
      short: "Discounts",
      val: discountsNum,
      display: `-${sym}${discountsNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#7c3aed",
      darkColor: "#a78bfa",
    },
    {
      label: "Net Profit",
      short: "Net Profit",
      val: Math.abs(netProfitNum),
      display: `${netProfitNum < 0 ? "-" : ""}${sym}${Math.abs(netProfitNum).toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: netProfitNum >= 0 ? "#059669" : "#e11d48",
      darkColor: netProfitNum >= 0 ? "#34d399" : "#fb7185",
    },
  ];
  const profitChartMax = Math.max(1, ...profitBars.map((b) => b.val));

  // Funnel counts & dynamic conversion per selected audience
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

  // Daily trend chart geometry
  const maxTrendViews = Math.max(1, ...dailyTrend.map((d) => d.views));

  // Fixed Zone 1 View & Conversion KPI numbers
  const viewStep = data?.analytics.funnel.find((s) => s.stage === "product_view");
  const impStep = data?.analytics.funnel.find(
    (s) => s.stage === "product_impression"
  );
  const purchaseStep = data?.analytics.funnel.find((s) => s.stage === "purchase");
  const totalViews = viewStep?.totalCount ?? 0;
  const viewToPurchasePct =
    totalViews > 0
      ? Number((((purchaseStep?.totalCount ?? 0) / totalViews) * 100).toFixed(1))
      : 0;

  // Top performers
  const prods = data?.analytics.topProducts ?? [];
  const mostSold = [...prods].sort((a, b) => b.unitsSold - a.unitsSold)[0];
  const highestProfit = [...prods].sort((a, b) => b.profit - a.profit)[0];
  const topCat = [...(data?.analytics.topCategories ?? [])].sort(
    (a, b) => b.revenue - a.revenue
  )[0];

  return (
    <div className="space-y-4">
      {/* Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span className="font-medium text-foreground">Live</span>
            {lastUpdated ? (
              <span className="tabular-nums text-muted-foreground">
                ·{" "}
                {lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={() => void fetchData(true)}
            disabled={refreshing}
            title="Refresh now"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={customizing ? "default" : "outline"}
            onClick={() => setCustomizing((prev) => !prev)}
            className="h-8 rounded-full px-3 text-xs"
          >
            <SlidersHorizontal className="size-3.5" />
            {customizing ? "Done" : "Customize"}
          </Button>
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
      </div>

      {/* Customize Toolbar & Add/Manage Widgets Panel */}
      <AnimatedCollapse open={customizing}>
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LayoutGrid className="size-4 text-foreground" />
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Customize Your Dashboard
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Drag widgets anywhere—even below another card—resize from edges or bottom-right corner, or add/hide widgets. Saved to your account across devices.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary p-0.5 text-[11px]">
                <span className="pl-2 pr-1 text-[10px] font-medium text-muted-foreground">
                  Trend:
                </span>
                {([7, 15, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTrendDays(d)}
                    className={`cursor-pointer rounded-full px-2 py-1 font-medium tabular-nums transition-colors ${
                      (layoutPref.trendDays ?? 15) === d
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded-full border border-border bg-secondary p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDensity("standard")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors ${
                    layoutPref.density === "standard"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => setDensity("compact")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors ${
                    layoutPref.density === "compact"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Compact
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void resetLayout()}
              >
                <RotateCcw className="size-3.5" />
                Reset Default
              </Button>
            </div>
          </div>

          <div className="border-t border-border/70 pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Add / Manage Widgets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DASHBOARD_WIDGET_REGISTRY.map((meta) => {
                const cfg = layoutPref.widgets.find((w) => w.id === meta.id);
                const visible = cfg ? !cfg.hidden : !meta.defaultHidden;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => updateWidget(meta.id, { hidden: visible })}
                    title={meta.description}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      visible
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {visible ? (
                      <Check className="size-3" />
                    ) : (
                      <Plus className="size-3" />
                    )}
                    {meta.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </AnimatedCollapse>

      {error ? (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <div ref={gridContainerRef} className="admin-widget-grid w-full">
        {(() => {
          const visibleWidgets = layoutPref.widgets.filter((w) => !w.hidden);

          const trendDays = layoutPref.trendDays ?? 15;
          const kpiSlice = (data?.kpiDailyTrends ?? []).slice(-trendDays);

          const renderWidgetContent = (id: string): React.ReactNode => {
            switch (id) {
              case "kpi_sales":
                return (
        <KpiBentoCard
          icon={ShoppingBag}
          label="Total Sales"
          value={loading ? "—" : `${sym}${p?.grossRevenue ?? "0.00"}`}
          delta={p ? `${p.orderCount} orders` : undefined}
          deltaTone="neutral"
          trend={kpiSlice.map((t) => ({ label: t.date, value: t.sales }))}
          trendTone="default"
          trendDaysLabel={`${trendDays}D`}
          subtext={
            p
              ? `Net ${sym}${p.netRevenue} · ${p.rtoCount} RTO`
              : "Product sales excluding cancelled/RTO"
          }
        />
                );
              case "kpi_profit":
                return (
        <KpiBentoCard
          highlight
          icon={TrendingUp}
          label="Net Profit"
          value={loading ? "—" : `${sym}${p?.netProfit ?? "0.00"}`}
          delta={p ? `${p.netMarginPct}% margin` : undefined}
          deltaTone={netProfitNum >= 0 ? "positive" : "negative"}
          trend={kpiSlice.map((t) => ({ label: t.date, value: t.profit }))}
          trendTone="positive"
          trendDaysLabel={`${trendDays}D`}
          subtext={
            p
              ? `After ${sym}${p.cogs} product cost & ${sym}${p.adSpend} ads`
              : "Sales − Product Cost − Shipping Loss − Ads"
          }
        />
                );
              case "kpi_views":
                return (
        <KpiBentoCard
          icon={Eye}
          label="Product Views & Conv."
          value={loading ? "—" : totalViews.toLocaleString()}
          delta={loading ? undefined : `${viewToPurchasePct}% conv`}
          deltaTone={viewToPurchasePct >= 3 ? "positive" : "neutral"}
          trend={kpiSlice.map((t) => ({ label: t.date, value: t.views }))}
          trendTone="sky"
          trendDaysLabel={`${trendDays}D`}
          subtext={`${(impStep?.totalCount ?? 0).toLocaleString()} impressions · ${purchaseStep?.totalCount ?? 0} purchases`}
        />
                );
              case "kpi_delivery":
                return (
        <KpiBentoCard
          icon={Truck}
          label="Delivery & Repeat"
          value={loading ? "—" : `${health?.deliverySuccessPct ?? 100}%`}
          delta={loading ? undefined : `${health?.repeatBuyerPct ?? 0}% repeat`}
          deltaTone={
            (health?.rtoRatePct ?? 0) > 15 ? "warning" : "positive"
          }
          trend={kpiSlice.map((t) => ({ label: t.date, value: t.deliveryRate }))}
          trendTone="amber"
          trendDaysLabel={`${trendDays}D`}
          subtext={`RTO rate ${health?.rtoRatePct ?? 0}% · ${data?.operations.activeStockLocks ?? 0} active locks`}
        />
                );
              case "action_queue":
                if (loading) {
                  return (
                    <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground">
                      Loading operational queue...
                    </div>
                  );
                }
                return (
        attentionItems.length > 0 ? (
          <section className="rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Action Queue
              </h2>
              <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                {attentionItems.length} active
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs @sm:grid-cols-2 @lg:grid-cols-4">
              {attentionItems.map((item) => {
                const categoryLabel =
                  item.id === "out_of_stock"
                    ? "OUT OF STOCK"
                    : item.id === "negative_profit"
                      ? "PROFIT ALERT"
                      : item.id === "unbooked_orders"
                        ? "DISPATCH"
                        : item.id === "pending_rto"
                          ? "RTO INSPECTION"
                          : item.id === "pending_returns"
                            ? "RETURNS"
                            : item.id === "low_stock"
                              ? "INVENTORY"
                              : item.id === "pending_reviews"
                                ? "REVIEWS"
                                : "CAMPAIGNS";

                const actionColor =
                  item.severity === "critical"
                    ? "text-rose-600 dark:text-rose-400"
                    : item.severity === "high"
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300";

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex flex-col justify-between rounded-xl border border-border/70 bg-secondary/35 p-3.5 transition-colors hover:bg-secondary/60"
                  >
                    <div>
                      <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                        {categoryLabel}
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-foreground">
                        {item.title}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-muted-foreground">
                        {item.detail}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-0.5 font-medium ${actionColor}`}
                      >
                        {item.actionLabel}
                        <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2 text-foreground">
              <CheckCircle2 className="size-3.5 text-emerald-500" />
              All operations clear — nothing pending.
            </span>
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
            >
              Analytics <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )
                );
              case "revenue_profit_breakdown":
                return (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Revenue vs. Net Profit Breakdown
              </h2>
              {hoveredBarIdx !== null && profitBars[hoveredBarIdx] ? (
                <p className="text-xs text-muted-foreground">
                  {profitBars[hoveredBarIdx]!.label}:{" "}
                  {profitBars[hoveredBarIdx]!.display} (
                  {grossSalesNum > 0
                    ? ((profitBars[hoveredBarIdx]!.val / grossSalesNum) * 100).toFixed(1)
                    : "0.0"}
                  % of sales)
                </p>
              ) : null}
            </div>
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Full Analytics <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {/* Pure SVG Vertical Column Chart (Edge-to-Edge via ResizeObserver) */}
          <div ref={setProfitWrapEl} className="min-h-[120px] w-full flex-1">
            <svg
              viewBox={`0 0 ${profitW} ${profitH}`}
              width={profitW}
              height={profitH}
              className="block h-full w-full"
              role="img"
              aria-label="Revenue vs Net Profit column graph"
            >
              {/* Horizontal dashed gridlines & Y ticks */}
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

              {/* Columns */}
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
                      className="transition-all duration-200 dark:hidden"
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={6}
                      fill={bar.darkColor}
                      opacity={dimmed ? 0.35 : 0.92}
                      className="hidden transition-all duration-200 dark:block"
                    />
                    {/* Value above bar */}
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
                    {/* X-axis label */}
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
              case "fulfillment_health":
                return (
        <div className="flex flex-col justify-between gap-[clamp(8px,3cqh,20px)] rounded-xl border border-border bg-card p-[clamp(10px,4cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
          <div>
            <h2 className="text-[clamp(12px,4cqw,14px)] font-semibold text-foreground">
              Fulfillment &amp; Retention Health
            </h2>
          </div>

          <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-1">
            <div className="relative flex size-[clamp(74px,min(38cqw,38cqh),160px)] items-center justify-center rounded-full border-[clamp(6px,3cqw,11px)] border-secondary">
              <div className="text-center">
                <p className="text-[clamp(15px,7.5cqw,26px)] font-semibold tracking-tight tabular-nums text-foreground">
                  {health?.deliverySuccessPct ?? 100}%
                </p>
                <p className="text-[clamp(9px,3cqw,11px)] text-muted-foreground">
                  Delivery Rate
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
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
                );
              case "conversion_funnel":
                return (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                View &amp; Conversion Retention Funnel
              </h2>
              {funnelView === "trend" &&
              hoveredTrendIdx !== null &&
              dailyTrend[hoveredTrendIdx] ? (
                <p className="text-xs text-muted-foreground">
                  {dailyTrend[hoveredTrendIdx]!.date} ·{" "}
                  {dailyTrend[hoveredTrendIdx]!.views} views ·{" "}
                  {dailyTrend[hoveredTrendIdx]!.purchases} purchases
                </p>
              ) : funnelView === "funnel" &&
                hoveredFunnelIdx !== null &&
                funnelValues[hoveredFunnelIdx] ? (
                <p className="text-xs text-muted-foreground">
                  {funnelValues[hoveredFunnelIdx]!.stage}:{" "}
                  {funnelValues[hoveredFunnelIdx]!.count} (
                  {funnelValues[hoveredFunnelIdx]!.conv}% step conv)
                </p>
              ) : null}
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

          <div ref={setFunnelWrapEl} className="min-h-[120px] w-full flex-1">
            {funnelView === "trend" ? (
              dailyTrend.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  No daily view data in this period.
                </p>
              ) : (
                <div className="flex h-full flex-col justify-between">
                  <svg
                    viewBox={`0 0 ${funnelW} ${funnelH}`}
                    width={funnelW}
                    height={funnelH}
                    className="block min-h-[100px] w-full flex-1"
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
                              i === Math.floor(n / 2);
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
                                    <circle
                                      cx={p.x}
                                      cy={p.yViews}
                                      r={4}
                                      fill="#0284c7"
                                    />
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
                  <div className="mt-1 flex items-center justify-end gap-4 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-sky-500" />
                      Product Views
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      Purchases
                    </span>
                  </div>
                </div>
              )
            ) : (
              <svg
                viewBox={`0 0 ${funnelW} ${funnelH}`}
                width={funnelW}
                height={funnelH}
                className="block h-full w-full"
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
        </div>
                );
              case "top_performers":
                return (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Top Performers
            </h2>
            <Link
              href="/admin/analytics"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Leaderboard <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
              <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                Most Sold Product
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {mostSold?.productTitle ?? "—"}
              </p>
              <p className="mt-0.5 tabular-nums text-muted-foreground">
                {mostSold
                  ? `${mostSold.unitsSold} units sold · ${sym}${mostSold.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })} sales`
                  : "No sales in this window"}
              </p>
            </div>

            <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
              <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                Highest Profit Product
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {highestProfit?.productTitle ?? "—"}
              </p>
              <p className="mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-300">
                {highestProfit
                  ? `${sym}${highestProfit.profit.toLocaleString("en-US", { maximumFractionDigits: 0 })} profit`
                  : "No profit data yet"}
              </p>
            </div>

            <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
              <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                Top Category
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {topCat?.categoryName ?? "—"}
              </p>
              <p className="mt-0.5 tabular-nums text-muted-foreground">
                {topCat
                  ? `${sym}${topCat.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })} · ${topCat.orderCount} orders`
                  : "No category orders yet"}
              </p>
            </div>
          </div>
        </div>
                );
              case "site_health":
                return (
      <div className="rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-secondary text-foreground">
              <Activity className="size-4 text-emerald-500" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Site Health &amp; Live Traffic
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Admin Dashboard + Storefront telemetry
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                healthSnap?.overallStatus === "incident"
                  ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : healthSnap?.overallStatus === "degraded"
                    ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  healthSnap?.overallStatus === "incident"
                    ? "bg-rose-500"
                    : healthSnap?.overallStatus === "degraded"
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
              />
              {healthSnap?.overallStatus === "incident"
                ? "Incident"
                : healthSnap?.overallStatus === "degraded"
                  ? "Degraded"
                  : "Healthy"}
            </span>
            <Link
              href="/admin/health"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              View Details <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 @xs:grid-cols-2 @md:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
            <p className="text-[11px] text-muted-foreground">Active Right Now</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
              {healthSnap ? healthSnap.activeVisitors.total : "—"}
            </p>
            <p className="text-[10.5px] text-muted-foreground">
              {healthSnap
                ? `${healthSnap.activeVisitors.bySurface.storefront} store · ${healthSnap.activeVisitors.bySurface.admin} admin`
                : "Loading..."}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
            <p className="text-[11px] text-muted-foreground">Avg Load Time</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
              {healthSnap && healthSnap.performance.avgDomLoadMs > 0
                ? `${healthSnap.performance.avgDomLoadMs} ms`
                : "—"}
            </p>
            <p className="text-[10.5px] text-muted-foreground">
              {healthSnap?.performance.avgLcpMs
                ? `LCP ${healthSnap.performance.avgLcpMs} ms`
                : "Waiting for samples"}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
            <p className="text-[11px] text-muted-foreground">DB Latency</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
              {healthSnap ? `${healthSnap.infrastructure.dbLatencyMs} ms` : "—"}
            </p>
            <p className="text-[10.5px] text-muted-foreground">PostgreSQL live ping</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
            <p className="text-[11px] text-muted-foreground">Open Crashes</p>
            <p
              className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                (healthSnap?.crashes.openCount ?? 0) > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {healthSnap ? healthSnap.crashes.openCount : "—"}
            </p>
            <p className="text-[10.5px] text-muted-foreground">Frontend &amp; API 5xx</p>
          </div>
        </div>
      </div>
                );
              case "quick_shortcuts":
                return (
                  <div className="rounded-xl border border-border bg-card p-5 shadow-2xs">
                    <h2 className="text-sm font-semibold text-foreground">Quick Shortcuts</h2>
                    <div className="mt-3 grid grid-cols-1 gap-2 text-xs @xs:grid-cols-2 @md:grid-cols-3">
                      {[
                        { label: "New Order", href: "/admin/orders?new=1" },
                        { label: "New Product", href: "/admin/catalog?tab=products&new=1" },
                        { label: "Offers & Coupons", href: "/admin/offers" },
                        { label: "Site Health", href: "/admin/health" },
                        { label: "Store Settings", href: "/admin/settings" },
                        { label: "Analytics", href: "/admin/analytics" },
                      ].map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="flex items-center justify-between rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 font-medium text-foreground transition-colors hover:bg-secondary"
                        >
                          <span>{link.label}</span>
                          <ArrowRight className="size-3.5 text-muted-foreground" />
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              case "low_stock_watchlist":
                return (
                  <div className="rounded-xl border border-border bg-card p-5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-foreground">Inventory &amp; Stock Locks</h2>
                      <Link
                        href="/admin/catalog?tab=products&low_stock=1"
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        Manage <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-xs @xs:grid-cols-2">
                      <div className="rounded-xl border border-border/70 bg-secondary/40 p-3">
                        <p className="text-[11px] text-muted-foreground">Active Stock Locks</p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                          {data?.operations.activeStockLocks ?? 0}
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-secondary/40 p-3">
                        <p className="text-[11px] text-muted-foreground">Pending Operations</p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                          {attentionItems.length}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              default:
                return null;
            }
          };

          const rglLayout: Layout = visibleWidgets.map((w) => {
            const meta = DASHBOARD_WIDGET_REGISTRY.find((m) => m.id === w.id);
            return {
              i: w.id,
              x: w.x,
              y: w.y,
              w: w.w,
              h: w.h,
              minW: meta?.minW ?? 4,
              minH: meta?.minH ?? 3,
            };
          });

          const childrenNodes = visibleWidgets.map((cfg) => {
            const meta = DASHBOARD_WIDGET_REGISTRY.find((m) => m.id === cfg.id);
            if (!meta) return null;
            const content = renderWidgetContent(cfg.id);
            if (!content) return null;
            return (
              <div key={cfg.id} className="h-full w-full">
                <DashboardWidgetShell
                  title={meta.title}
                  density={layoutPref.density}
                  customizing={customizing}
                  onHide={() => updateWidget(cfg.id, { hidden: true })}
                >
                  {content}
                </DashboardWidgetShell>
              </div>
            );
          });

          if (!gridMounted || gridWidth < 768) {
            return <div className="space-y-4">{childrenNodes}</div>;
          }

          return (
            <GridLayout
              width={gridWidth}
              layout={rglLayout}
              compactor={verticalCompactor}
              gridConfig={{
                cols: DASHBOARD_COLS,
                rowHeight: 28,
                margin: layoutPref.density === "compact" ? [10, 10] : [14, 14],
                containerPadding: [0, 0],
              }}
              dragConfig={{
                enabled: customizing,
                cancel: "button, a, input, select, .widget-no-drag",
              }}
              resizeConfig={{
                enabled: customizing,
                handles: ["se", "e", "s"],
              }}
              onDragStop={syncFromRgl}
              onResizeStop={syncFromRgl}
            >
              {childrenNodes}
            </GridLayout>
          );
        })()}
      </div>
    </div>
  );
}
