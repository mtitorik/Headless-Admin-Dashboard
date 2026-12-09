import type {
  DashboardDensity,
  DashboardLayoutPreference,
  DashboardTrendDays,
  DashboardWidgetConfig,
} from "@/db/schema";

export type DashboardWidgetId =
  | "kpi_sales"
  | "kpi_profit"
  | "kpi_views"
  | "kpi_delivery"
  | "action_queue"
  | "revenue_profit_breakdown"
  | "fulfillment_health"
  | "conversion_funnel"
  | "top_performers"
  | "quick_shortcuts"
  | "low_stock_watchlist"
  | "order_status_pipeline"
  | "orders_aov_chart"
  | "wishlist_insights"
  | "abandoned_carts"
  | "payment_zone_mix"
  | "customer_loyalty"
  | "recent_orders"
  | "traffic_overview";

export type DashboardWidgetCategory =
  | "Performance"
  | "Operations"
  | "Audience Insights"
  | "Financials"
  | "Merchandising";

export type DashboardWidgetPreviewType =
  | "kpi"
  | "bars"
  | "donut"
  | "trend"
  | "funnel"
  | "pipeline"
  | "feed"
  | "traffic";

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  category: DashboardWidgetCategory;
  previewType: DashboardWidgetPreviewType;
  defaultPos: { x: number; y: number; w: number; h: number };
  minW: number;
  minH: number;
  defaultHidden?: boolean;
}

export const DASHBOARD_COLS = 24;

export const DASHBOARD_WIDGET_REGISTRY: DashboardWidgetMeta[] = [
  {
    id: "kpi_sales",
    title: "Total Sales",
    description: "Gross & net sales KPI and RTO count",
    category: "Financials",
    previewType: "kpi",
    defaultPos: { x: 0, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_profit",
    title: "Net Profit",
    description: "True net profit & margin after costs",
    category: "Financials",
    previewType: "kpi",
    defaultPos: { x: 6, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_views",
    title: "Product Views & Conv.",
    description: "Storefront views, impressions & conversion",
    category: "Audience Insights",
    previewType: "kpi",
    defaultPos: { x: 12, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_delivery",
    title: "Delivery & Repeat",
    description: "Delivery success, repeat buyers & stock locks",
    category: "Operations",
    previewType: "kpi",
    defaultPos: { x: 18, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "action_queue",
    title: "Action Queue",
    description: "Pending operational tasks & alerts",
    category: "Operations",
    previewType: "feed",
    defaultPos: { x: 0, y: 4, w: 24, h: 6 },
    minW: 6,
    minH: 2,
  },
  {
    id: "revenue_profit_breakdown",
    title: "Revenue vs. Net Profit",
    description: "Waterfall chart from Gross Sales to Net Profit",
    category: "Financials",
    previewType: "bars",
    defaultPos: { x: 0, y: 9, w: 16, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "fulfillment_health",
    title: "Fulfillment & Retention",
    description: "Delivery rate, RTO return & repeat buyers",
    category: "Performance",
    previewType: "donut",
    defaultPos: { x: 16, y: 9, w: 8, h: 10 },
    minW: 6,
    minH: 7,
  },
  {
    id: "conversion_funnel",
    title: "Conversion Funnel",
    description: "Storefront impressions to purchase drop-off",
    category: "Audience Insights",
    previewType: "funnel",
    defaultPos: { x: 0, y: 19, w: 16, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "top_performers",
    title: "Top Performers",
    description: "Most sold, highest profit & top category",
    category: "Merchandising",
    previewType: "feed",
    defaultPos: { x: 16, y: 19, w: 8, h: 10 },
    minW: 6,
    minH: 7,
  },
  {
    id: "traffic_overview",
    title: "Traffic & Live Health",
    description: "Visitors, sources, devices, active pages & site health telemetry",
    category: "Audience Insights",
    previewType: "traffic",
    defaultPos: { x: 0, y: 31, w: 24, h: 5 },
    minW: 8,
    minH: 4,
  },
  {
    id: "quick_shortcuts",
    title: "Quick Shortcuts",
    description: "1-click links to Orders, Catalog, Offers & Health",
    category: "Operations",
    previewType: "pipeline",
    defaultPos: { x: 0, y: 35, w: 12, h: 6 },
    minW: 6,
    minH: 4,
    defaultHidden: true,
  },
  {
    id: "low_stock_watchlist",
    title: "Low Stock Watchlist",
    description: "Inventory alerts & stock reservation status",
    category: "Merchandising",
    previewType: "feed",
    defaultPos: { x: 12, y: 35, w: 12, h: 6 },
    minW: 6,
    minH: 4,
    defaultHidden: true,
  },
  {
    id: "order_status_pipeline",
    title: "Orders Pipeline",
    description: "Live order counts by status, today's orders & AOV",
    category: "Operations",
    previewType: "pipeline",
    defaultPos: { x: 0, y: 38, w: 24, h: 6 },
    minW: 8,
    minH: 5,
  },
  {
    id: "orders_aov_chart",
    title: "Orders & AOV Trend",
    description: "Daily order volume & average order value chart",
    category: "Performance",
    previewType: "trend",
    defaultPos: { x: 0, y: 44, w: 14, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "wishlist_insights",
    title: "Wishlist Insights",
    description: "Wishlist count, potential value, trend & top saved items",
    category: "Merchandising",
    previewType: "trend",
    defaultPos: { x: 14, y: 44, w: 10, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "abandoned_carts",
    title: "Abandoned Carts",
    description: "Active vs. idle carts, unrecovered value & top items",
    category: "Merchandising",
    previewType: "feed",
    defaultPos: { x: 0, y: 54, w: 8, h: 9 },
    minW: 6,
    minH: 6,
  },
  {
    id: "payment_zone_mix",
    title: "Payment & Zone Mix",
    description: "COD vs. prepaid split, RTO comparison & top zones",
    category: "Operations",
    previewType: "bars",
    defaultPos: { x: 8, y: 54, w: 8, h: 9 },
    minW: 6,
    minH: 6,
  },
  {
    id: "customer_loyalty",
    title: "Customer & Loyalty",
    description: "New vs. repeat buyers, wallet credits, coins & risk flags",
    category: "Audience Insights",
    previewType: "donut",
    defaultPos: { x: 16, y: 54, w: 8, h: 9 },
    minW: 6,
    minH: 6,
  },
  {
    id: "recent_orders",
    title: "Recent Orders",
    description: "Live feed of the latest incoming orders",
    category: "Operations",
    previewType: "feed",
    defaultPos: { x: 0, y: 63, w: 24, h: 9 },
    minW: 8,
    minH: 6,
  },
];

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutPreference = {
  density: "standard",
  trendDays: 15,
  widgets: DASHBOARD_WIDGET_REGISTRY.map((w) => ({
    id: w.id,
    x: w.defaultPos.x,
    y: w.defaultPos.y,
    w: w.defaultPos.w,
    h: w.defaultPos.h,
    pinned: false,
    hidden: Boolean(w.defaultHidden),
  })),
};

const VALID_IDS = new Set<string>(DASHBOARD_WIDGET_REGISTRY.map((w) => w.id));

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function mergeDashboardLayout(
  saved?: Partial<DashboardLayoutPreference> | null
): DashboardLayoutPreference {
  const density: DashboardDensity =
    saved?.density === "compact" ? "compact" : "standard";
  const trendDays: DashboardTrendDays =
    saved?.trendDays === 7 || saved?.trendDays === 30 ? saved.trendDays : 15;

  const seen = new Set<string>();
  const merged: DashboardWidgetConfig[] = [];

  for (const item of saved?.widgets ?? []) {
    if (!item || !VALID_IDS.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    const meta = DASHBOARD_WIDGET_REGISTRY.find((m) => m.id === item.id)!;

    // Gracefully handle legacy layouts that didn't have x/y/w/h
    const hasCoords =
      typeof item.x === "number" &&
      typeof item.y === "number" &&
      typeof item.w === "number" &&
      typeof item.h === "number";

    const w = hasCoords
      ? clampInt(item.w, meta.minW, DASHBOARD_COLS, meta.defaultPos.w)
      : meta.defaultPos.w;
    const x = hasCoords
      ? clampInt(item.x, 0, Math.max(0, DASHBOARD_COLS - w), meta.defaultPos.x)
      : meta.defaultPos.x;
    const y = hasCoords
      ? clampInt(item.y, 0, 200, meta.defaultPos.y)
      : meta.defaultPos.y;
    const h = hasCoords
      ? clampInt(item.h, meta.minH, 40, meta.defaultPos.h)
      : meta.defaultPos.h;

    merged.push({
      id: item.id,
      x,
      y,
      w,
      h,
      pinned: Boolean(item.pinned),
      hidden: Boolean(item.hidden),
    });
  }

  for (const meta of DASHBOARD_WIDGET_REGISTRY) {
    if (!seen.has(meta.id)) {
      merged.push({
        id: meta.id,
        x: meta.defaultPos.x,
        y: meta.defaultPos.y,
        w: meta.defaultPos.w,
        h: meta.defaultPos.h,
        pinned: false,
        hidden: Boolean(meta.defaultHidden),
      });
    }
  }

  return { density, trendDays, widgets: merged };
}
