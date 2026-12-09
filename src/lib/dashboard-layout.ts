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
  | "site_health"
  | "quick_shortcuts"
  | "low_stock_watchlist";

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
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
    defaultPos: { x: 0, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_profit",
    title: "Net Profit",
    description: "True net profit & margin after costs",
    defaultPos: { x: 6, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_views",
    title: "Product Views & Conv.",
    description: "Storefront views, impressions & conversion",
    defaultPos: { x: 12, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "kpi_delivery",
    title: "Delivery & Repeat",
    description: "Delivery success, repeat buyers & stock locks",
    defaultPos: { x: 18, y: 0, w: 6, h: 4 },
    minW: 4,
    minH: 3,
  },
  {
    id: "action_queue",
    title: "Action Queue",
    description: "Pending operational tasks & alerts",
    defaultPos: { x: 0, y: 4, w: 24, h: 6 },
    minW: 6,
    minH: 4,
  },
  {
    id: "revenue_profit_breakdown",
    title: "Revenue vs. Net Profit",
    description: "Waterfall chart from Gross Sales to Net Profit",
    defaultPos: { x: 0, y: 9, w: 16, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "fulfillment_health",
    title: "Fulfillment & Retention",
    description: "Delivery rate, RTO return & repeat buyers",
    defaultPos: { x: 16, y: 9, w: 8, h: 10 },
    minW: 6,
    minH: 7,
  },
  {
    id: "conversion_funnel",
    title: "Conversion Funnel",
    description: "Storefront impressions to purchase drop-off",
    defaultPos: { x: 0, y: 19, w: 16, h: 10 },
    minW: 8,
    minH: 7,
  },
  {
    id: "top_performers",
    title: "Top Performers",
    description: "Most sold, highest profit & top category",
    defaultPos: { x: 16, y: 19, w: 8, h: 10 },
    minW: 6,
    minH: 7,
  },
  {
    id: "site_health",
    title: "Site Health & Live Traffic",
    description: "Live visitors, load time, DB latency & crashes",
    defaultPos: { x: 0, y: 31, w: 24, h: 7 },
    minW: 8,
    minH: 5,
  },
  {
    id: "quick_shortcuts",
    title: "Quick Shortcuts",
    description: "1-click links to Orders, Catalog, Offers & Health",
    defaultPos: { x: 0, y: 35, w: 12, h: 6 },
    minW: 6,
    minH: 4,
    defaultHidden: true,
  },
  {
    id: "low_stock_watchlist",
    title: "Low Stock Watchlist",
    description: "Inventory alerts & stock reservation status",
    defaultPos: { x: 12, y: 35, w: 12, h: 6 },
    minW: 6,
    minH: 4,
    defaultHidden: true,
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
