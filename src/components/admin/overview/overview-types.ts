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

export interface DailyFinancialPoint {
  date: string;
  orders: number;
  revenue: number;
  aov: number;
  cogs: number;
  adSpend: number;
  deliveryLoss: number;
  totalCost: number;
  netProfit: number;
}

export interface OrderBreakdownData {
  totalOrders: number;
  activeOrders: number;
  todayOrders: number;
  aov: number;
  statusCounts: {
    pending: number;
    confirmed: number;
    packed: number;
    shipped: number;
    delivered: number;
    rto: number;
    cancelled: number;
    exchanged: number;
  };
  paymentMix: Array<{
    method: "cod" | "online" | "hybrid";
    orders: number;
    revenue: number;
    rtoCount: number;
    rtoRatePct: number;
  }>;
  hourlyDistribution: Array<{ hour: number; orders: number }>;
  dailyFinancials: DailyFinancialPoint[];
}

export interface WishlistSummaryData {
  totalItems: number;
  uniqueWishlists: number;
  potentialRevenue: number;
  periodAdds: number;
  conversionRate7dPct: number;
  conversionRate30dPct: number;
  topProducts: Array<{
    productId: string;
    productTitle: string;
    wishlistCount: number;
    price: number;
    availableQty: number;
    periodPurchases: number;
  }>;
}

export interface CartSummaryData {
  activeCarts: number;
  abandonedCarts: number;
  totalCartItems: number;
  activeValue: number;
  abandonedValue: number;
  topAbandonedProducts: Array<{
    productId: string;
    productTitle: string;
    qty: number;
    value: number;
  }>;
}

export interface ZonePerformanceItem {
  zoneName: string;
  orders: number;
  revenue: number;
  deliveredCount: number;
  rtoCount: number;
  deliveryRatePct: number;
  rtoRatePct: number;
}

export interface ReturnsSummaryData {
  totalRequests: number;
  pendingCount: number;
  approvedCount: number;
  completedCount: number;
  rejectedCount: number;
  totalRefunded: number;
  storeCreditRefunded: number;
  manualPayoutRefunded: number;
  restockedUnits: number;
  damagedUnits: number;
  topReasons: Array<{ reason: string; count: number }>;
}

export interface CustomerLoyaltyData {
  totalCustomers: number;
  newCustomersInPeriod: number;
  returningBuyersInPeriod: number;
  watchFlagCount: number;
  blockedFlagCount: number;
  totalStoreCreditLiability: number;
  totalRewardCoinsLiability: number;
  walletsWithBalance: number;
}

export interface TrafficSummaryData {
  uniqueVisitors: number;
  loggedInVisitors: number;
  guestVisitors: number;
  totalEvents: number;
  liveNow: {
    total: number;
    storefront: number;
    admin: number;
  };
  sources: Array<{
    source: string;
    visitors: number;
    events: number;
  }>;
  devices: {
    desktop: number;
    mobile: number;
    tablet: number;
  };
  topBrowsers: Array<{ name: string; count: number }>;
  topOs: Array<{ name: string; count: number }>;
  activePages?: Array<{ path: string; surface: string; visitors: number }>;
}

export interface RecentOrderItem {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  totalAmount: string;
  paymentMethod: "cod" | "online" | "hybrid";
  orderStatus: string;
  createdAt: string;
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
    orderBreakdown?: OrderBreakdownData;
    wishlistSummary?: WishlistSummaryData;
    cartSummary?: CartSummaryData;
    zonePerformance?: ZonePerformanceItem[];
    returnsSummary?: ReturnsSummaryData;
    customerLoyalty?: CustomerLoyaltyData;
    trafficSummary?: TrafficSummaryData;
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
  recentOrders?: RecentOrderItem[];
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
