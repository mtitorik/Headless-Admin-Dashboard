"use client";

import * as React from "react";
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
import { BentoGrid } from "@/components/admin/bento-grid";
import { DashboardWidgetShell } from "@/components/admin/dashboard-widget-shell";
import { KpiBentoCard } from "@/components/admin/kpi-bento-card";
import { ActionQueueBox } from "@/components/admin/overview/action-queue-box";
import { ConversionFunnelChartBox } from "@/components/admin/overview/conversion-funnel-chart-box";
import { FulfillmentHealthBox } from "@/components/admin/overview/fulfillment-health-box";
import { LowStockWatchlistBox } from "@/components/admin/overview/low-stock-watchlist-box";
import {
  type CommandCenterPayload,
  type OverviewHealthSnapshot,
} from "@/components/admin/overview/overview-types";
import { OverviewToolbar } from "@/components/admin/overview/overview-toolbar";
import { QuickShortcutsBox } from "@/components/admin/overview/quick-shortcuts-box";
import {
  type ProfitBarItem,
  RevenueProfitChartBox,
} from "@/components/admin/overview/revenue-profit-chart-box";
import { SiteHealthBox } from "@/components/admin/overview/site-health-box";
import { TopPerformersBox } from "@/components/admin/overview/top-performers-box";

export function OverviewClient({
  initialLayout,
}: {
  initialLayout: DashboardLayoutPreference;
}) {
  const [days, setDays] = React.useState<"1" | "7" | "30" | "90">("30");
  const [data, setData] = React.useState<CommandCenterPayload | null>(null);
  const [healthSnap, setHealthSnap] = React.useState<OverviewHealthSnapshot | null>(
    null
  );
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);

  const [layoutPref, setLayoutPref] = React.useState<DashboardLayoutPreference>(
    initialLayout
  );
  const [customizing, setCustomizing] = React.useState(false);
  const saveTimerRef = React.useRef<number | null>(null);
  const { width: gridWidth, containerRef: gridContainerRef, mounted: gridMounted } =
    useContainerWidth();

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
    patch: Partial<{ x: number; y: number; w: number; h: number; hidden: boolean }>
  ) {
    persistLayout({
      ...layoutPref,
      widgets: layoutPref.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
  }

  function syncFromRgl(nextLayout: Layout) {
    const byId = new Map(nextLayout.map((item) => [item.i, item]));
    persistLayout({
      ...layoutPref,
      widgets: layoutPref.widgets.map((w) => {
        const item = byId.get(w.id);
        return item ? { ...w, x: item.x, y: item.y, w: item.w, h: item.h } : w;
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
          adminFetch<CommandCenterPayload>(`/api/admin/command-center?days=${days}`),
          adminFetch<OverviewHealthSnapshot>("/api/admin/health?ping=0&range=24h").catch(
            () => null
          ),
        ]);
        setData(res);
        if (hRes) setHealthSnap(hRes);
        setLastUpdated(new Date());
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Failed to load overview");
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
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchData(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchData]);

  const sym = data?.store.currencySymbol ?? "৳";
  const p = data?.analytics.profitability;
  const health = data?.health;
  const attentionItems = data?.attentionItems ?? [];
  const dailyTrend = data?.analytics.dailyTrend ?? [];

  const grossSalesNum = Number(p?.grossRevenue ?? 0);
  const cogsNum = Number(p?.cogs ?? 0);
  const adSpendNum = Number(p?.adSpend ?? 0);
  const delLossNum = Number(p?.deliveryLoss ?? 0);
  const discountsNum = Number(p?.discounts ?? 0) + Number(p?.coinRedemptionValue ?? 0);
  const netProfitNum = Number(p?.netProfit ?? 0);

  const profitBars: ProfitBarItem[] = [
    {
      label: "Gross Sales",
      short: "Sales",
      val: grossSalesNum,
      display: `${sym}${grossSalesNum.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#18181b",
      darkColor: "#e4e4e7",
    },
    {
      label: "Product Cost",
      short: "COGS",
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

  const impStep = data?.analytics.funnel.find((s) => s.stage === "product_impression");
  const viewStep = data?.analytics.funnel.find((s) => s.stage === "product_view");
  const purchaseStep = data?.analytics.funnel.find((s) => s.stage === "purchase");
  const totalViews = viewStep?.totalCount ?? 0;
  const viewToPurchasePct =
    totalViews > 0
      ? Number((((purchaseStep?.totalCount ?? 0) / totalViews) * 100).toFixed(1))
      : 0;

  const prods = data?.analytics.topProducts ?? [];
  const mostSold = [...prods].sort((a, b) => b.unitsSold - a.unitsSold)[0];
  const highestProfit = [...prods].sort((a, b) => b.profit - a.profit)[0];
  const topCat = [...(data?.analytics.topCategories ?? [])].sort(
    (a, b) => b.revenue - a.revenue
  )[0];

  const visibleWidgets = layoutPref.widgets.filter((w) => !w.hidden);
  const trendDays = layoutPref.trendDays ?? 15;
  const kpiSlice = (data?.kpiDailyTrends ?? []).slice(-trendDays);

  function renderWidgetContent(id: string): React.ReactNode {
    switch (id) {
      case "kpi_sales":
        return (
          <KpiBentoCard
            label="Total Sales"
            value={loading ? "—" : `${sym}${p?.grossRevenue ?? "0.00"}`}
            delta={p ? `${p.orderCount} orders` : undefined}
            deltaTone="neutral"
            trend={kpiSlice.map((t) => ({ label: t.date, value: t.sales }))}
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
            label="Net Profit"
            value={loading ? "—" : `${sym}${p?.netProfit ?? "0.00"}`}
            delta={p ? `${p.netMarginPct}% margin` : undefined}
            deltaTone={netProfitNum >= 0 ? "positive" : "negative"}
            trend={kpiSlice.map((t) => ({ label: t.date, value: t.profit }))}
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
            label="Product Views & Conv."
            value={loading ? "—" : totalViews.toLocaleString()}
            delta={loading ? undefined : `${viewToPurchasePct}% conv`}
            deltaTone={viewToPurchasePct >= 3 ? "positive" : "neutral"}
            trend={kpiSlice.map((t) => ({ label: t.date, value: t.views }))}
            trendDaysLabel={`${trendDays}D`}
            subtext={`${(impStep?.totalCount ?? 0).toLocaleString()} impressions · ${purchaseStep?.totalCount ?? 0} purchases`}
          />
        );
      case "kpi_delivery":
        return (
          <KpiBentoCard
            label="Delivery & Repeat"
            value={loading ? "—" : `${health?.deliverySuccessPct ?? 100}%`}
            delta={loading ? undefined : `${health?.repeatBuyerPct ?? 0}% repeat`}
            deltaTone={(health?.rtoRatePct ?? 0) > 15 ? "warning" : "positive"}
            trend={kpiSlice.map((t) => ({ label: t.date, value: t.deliveryRate }))}
            trendDaysLabel={`${trendDays}D`}
            subtext={`RTO rate ${health?.rtoRatePct ?? 0}% · ${data?.operations.activeStockLocks ?? 0} active locks`}
          />
        );
      case "action_queue":
        return <ActionQueueBox loading={loading} items={attentionItems} />;
      case "revenue_profit_breakdown":
        return (
          <RevenueProfitChartBox
            sym={sym}
            grossSalesNum={grossSalesNum}
            netProfitNum={netProfitNum}
            profitBars={profitBars}
          />
        );
      case "fulfillment_health":
        return (
          <FulfillmentHealthBox
            deliverySuccessPct={health?.deliverySuccessPct ?? 100}
            rtoRatePct={health?.rtoRatePct ?? 0}
            repeatBuyerPct={health?.repeatBuyerPct ?? 0}
          />
        );
      case "conversion_funnel":
        return (
          <ConversionFunnelChartBox
            funnel={data?.analytics.funnel ?? []}
            dailyTrend={dailyTrend}
          />
        );
      case "top_performers":
        return (
          <TopPerformersBox
            sym={sym}
            mostSold={mostSold}
            highestProfit={highestProfit}
            topCategory={topCat}
          />
        );
      case "site_health":
        return <SiteHealthBox healthSnap={healthSnap} />;
      case "quick_shortcuts":
        return <QuickShortcutsBox />;
      case "low_stock_watchlist":
        return (
          <LowStockWatchlistBox
            activeStockLocks={data?.operations.activeStockLocks ?? 0}
            pendingOperations={attentionItems.length}
          />
        );
      default:
        return null;
    }
  }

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

  return (
    <div className="space-y-4">
      <OverviewToolbar
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={() => void fetchData(true)}
        days={days}
        onDaysChange={setDays}
        customizing={customizing}
        onToggleCustomizing={() => setCustomizing((prev) => !prev)}
        layoutPref={layoutPref}
        onSetDensity={setDensity}
        onSetTrendDays={setTrendDays}
        onToggleWidget={(id, visible) => updateWidget(id, { hidden: visible })}
        onResetLayout={() => void resetLayout()}
      />

      {error ? (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <div ref={gridContainerRef} className="admin-widget-grid w-full">
        {!gridMounted || gridWidth < 960 ? (
          <BentoGrid density={layoutPref.density}>
            {visibleWidgets.map((cfg) => {
              const meta = DASHBOARD_WIDGET_REGISTRY.find((m) => m.id === cfg.id);
              if (!meta) return null;
              const content = renderWidgetContent(cfg.id);
              if (!content) return null;
              const isWide =
                cfg.id === "action_queue" ||
                cfg.id === "revenue_profit_breakdown" ||
                cfg.id === "conversion_funnel" ||
                cfg.id === "site_health";
              return (
                <div
                  key={cfg.id}
                  className={
                    isWide
                      ? "col-span-1 md:col-span-6 xl:col-span-12"
                      : "col-span-1 md:col-span-3 xl:col-span-6"
                  }
                >
                  <DashboardWidgetShell
                    title={meta.title}
                    density={layoutPref.density}
                    customizing={false}
                    scrollable={
                      cfg.id !== "conversion_funnel" &&
                      cfg.id !== "revenue_profit_breakdown"
                    }
                    onHide={() => updateWidget(cfg.id, { hidden: true })}
                  >
                    {content}
                  </DashboardWidgetShell>
                </div>
              );
            })}
          </BentoGrid>
        ) : (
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
            {visibleWidgets.map((cfg) => {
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
                    scrollable={
                      cfg.id !== "conversion_funnel" &&
                      cfg.id !== "revenue_profit_breakdown"
                    }
                    onHide={() => updateWidget(cfg.id, { hidden: true })}
                  >
                    {content}
                  </DashboardWidgetShell>
                </div>
              );
            })}
          </GridLayout>
        )}
      </div>
    </div>
  );
}
