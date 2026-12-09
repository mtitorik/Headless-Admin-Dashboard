export interface AttentionItem {
  id: string;
  severity: "critical" | "high" | "medium";
  title: string;
  detail: string;
  count: number;
  actionLabel: string;
  href: string;
}

export interface DailyTrendPoint {
  date: string;
  impressions: number;
  views: number;
  wishlists: number;
  cartAdds: number;
  checkoutStarts: number;
  purchases: number;
}

export interface CommandCenterPayload {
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

export interface OverviewHealthSnapshot {
  overallStatus: "healthy" | "degraded" | "incident";
  activeVisitors: {
    total: number;
    bySurface: { admin: number; storefront: number };
  };
  performance: { avgDomLoadMs: number; avgLcpMs: number };
  crashes: { openCount: number };
  infrastructure: { dbLatencyMs: number };
}

export function formatCompactMoney(val: number, sym: string): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${sym}${Math.round(abs)}`;
}
