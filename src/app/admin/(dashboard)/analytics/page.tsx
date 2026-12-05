"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  InteractiveInsightDonut,
  type InsightDonutAnchorCard,
  type InsightDonutSegment,
} from "@/components/admin/interactive-insight-donut";
import {
  FunnelAnalyticsPanel,
  type DailyTrendDatum,
} from "@/components/admin/funnel-analytics-panel";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";

interface AnalyticsOverview {
  periodDays: number;
  profitability: {
    orderCount: number;
    rtoCount: number;
    grossRevenue: string;
    discounts: string;
    coinRedemptionValue: string;
    totalCoinsRedeemed: number;
    partialRefunds: string;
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
  attributedWindows: Array<{
    intentStage: string;
    intentActors: number;
    converted7d: number;
    converted30d: number;
    rate7dPct: number;
    rate30dPct: number;
  }>;
  dailyTrend: DailyTrendDatum[];
  productFunnel: Array<{
    productId: string;
    productTitle: string;
    impressions: number;
    views: number;
    wishlists: number;
    cartAdds: number;
    purchases: number;
    viewToPurchasePct: number;
  }>;
  topProducts?: Array<{
    productId: string;
    productTitle: string;
    unitsSold: number;
    orderCount: number;
    revenue: number;
    profit: number;
    views: number;
  }>;
  topCategories?: Array<{
    categoryId: string;
    categoryName: string;
    orderCount: number;
    unitsSold: number;
    revenue: number;
    views: number;
  }>;
  couponPerformance?: Array<{
    code: string;
    discountLabel: string;
    isActive: boolean;
    lifetimeUsed: number;
    usageLimit: number | null;
    periodOrders: number;
    periodRevenue: number;
    periodDiscount: number;
  }>;
  offerSummary?: Array<{
    id: string;
    title: string;
    offerType: string;
    discountLabel: string;
    isActive: boolean;
  }>;
  channelAttribution: Array<{
    channel: string;
    orders: number;
    revenue: string;
    adSpend: string;
    roas: number | null;
  }>;
}

interface AdSpendLog {
  id: string;
  spendDate: string;
  channel: string;
  campaignName: string | null;
  amount: string;
  notes: string | null;
}

export default function AdminAnalyticsPage() {
  const [rangePreset, setRangePreset] = React.useState<
    "7" | "30" | "90" | "custom"
  >("30");
  const [customStart, setCustomStart] = React.useState(() =>
    new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [donutMode, setDonutMode] = React.useState<
    "profit" | "channels" | "funnel"
  >("profit");
  const [adSpendRange, setAdSpendRange] = React.useState<
    "7" | "30" | "90" | "all"
  >("30");
  const [productSort, setProductSort] = React.useState<
    "unitsSold" | "profit" | "revenue" | "views"
  >("unitsSold");
  const [categorySort, setCategorySort] = React.useState<
    "revenue" | "orderCount" | "unitsSold" | "views"
  >("revenue");
  const [overview, setOverview] = React.useState<AnalyticsOverview | null>(null);
  const [adLogs, setAdLogs] = React.useState<AdSpendLog[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  const [spendForm, setSpendForm] = React.useState({
    spendDate: new Date().toISOString().slice(0, 10),
    channel: "facebook",
    campaignName: "",
    amount: "",
    notes: "",
  });

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const qs =
        rangePreset === "custom"
          ? `start_date=${encodeURIComponent(customStart)}&end_date=${encodeURIComponent(customEnd)}`
          : `days=${rangePreset}`;
      const [ov, logs] = await Promise.all([
        adminFetch<AnalyticsOverview>(`/api/admin/analytics/overview?${qs}`),
        adminFetch<AdSpendLog[]>(`/api/admin/ad-spend?days=${adSpendRange}`),
      ]);
      setOverview(ov);
      setAdLogs(logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    }
  }, [rangePreset, customStart, customEnd, adSpendRange]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function handleAddSpend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await adminFetch("/api/admin/ad-spend", {
        method: "POST",
        body: JSON.stringify({
          spendDate: spendForm.spendDate,
          channel: spendForm.channel,
          campaignName: spendForm.campaignName || null,
          amount: spendForm.amount,
          notes: spendForm.notes || null,
        }),
      });
      setSpendForm((prev) => ({ ...prev, campaignName: "", amount: "", notes: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log ad spend");
    }
  }

  const donutConfig = React.useMemo<{
    title: string;
    subtitle: string;
    centerLabel: string;
    showCurrency: boolean;
    anchorCard?: InsightDonutAnchorCard;
    data: InsightDonutSegment[];
  }>(() => {
    if (!overview) {
      return {
        title: "Interactive Insight Breakdown",
        subtitle: "Loading analytics...",
        centerLabel: "Total",
        showCurrency: true,
        data: [],
      };
    }

    const rangeLabel =
      rangePreset === "custom"
        ? `${customStart} → ${customEnd}`
        : `Last ${rangePreset} days`;

    if (donutMode === "channels") {
      return {
        title: "Revenue by Acquisition Channel (UTM)",
        subtitle: `Click any channel card to filter slices · ${rangeLabel}`,
        centerLabel: "Channel Revenue",
        showCurrency: true,
        data: overview.channelAttribution.map((ch) => ({
          name: ch.channel.charAt(0).toUpperCase() + ch.channel.slice(1),
          value: Number.parseFloat(ch.revenue),
          description: `${ch.orders} order(s) · Ad Spend ৳${ch.adSpend}${ch.roas !== null ? ` · ${ch.roas}x ROAS` : ""}`,
        })),
      };
    }

    if (donutMode === "funnel") {
      return {
        title: "Storefront Funnel Event Share",
        subtitle: `Bot-filtered, 30-minute deduplicated events · ${rangeLabel}`,
        centerLabel: "Total Events",
        showCurrency: false,
        data: overview.funnel.map((step) => ({
          name: step.stage.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          value: step.totalCount,
          description: `User: ${step.loggedInCount} · Guest: ${step.guestCount} · Step conv: ${step.stepConversionPct}%`,
        })),
      };
    }

    const prof = overview.profitability;
    const grossSales = Number.parseFloat(prof.grossRevenue);
    const rawNetProfit = Number.parseFloat(prof.netProfit);
    const isLoss = rawNetProfit < 0;
    const netProfitPositive = Math.max(0, rawNetProfit);
    const discountAndCoins =
      Number.parseFloat(prof.discounts) +
      Number.parseFloat(prof.coinRedemptionValue);
    const partialRefundsNum = Number.parseFloat(prof.partialRefunds || "0");

    return {
      title: "Sales, Profit & Cost Breakdown",
      subtitle: isLoss
        ? `Operating at a Net Loss of -৳${Math.abs(rawNetProfit).toLocaleString("en-US", { minimumFractionDigits: 2 })} (${prof.netMarginPct}% margin) · ${rangeLabel}`
        : `Total Sales = Net Profit + Product Cost + Ads + Shipping Loss + Discounts · ${rangeLabel}`,
      centerLabel: "Total Sales",
      showCurrency: true,
      anchorCard: {
        name: "Total Sales",
        value: grossSales,
        badge: "100%",
        description: `${prof.orderCount} completed order(s) · ${prof.rtoCount} RTO${partialRefundsNum > 0 ? ` · ৳${prof.partialRefunds} refunded` : ""}`,
      },
      data: [
        {
          name: isLoss ? "Net Profit (Loss)" : "Net Profit",
          value: netProfitPositive,
          displayValue: rawNetProfit,
          negative: isLoss,
          description: isLoss
            ? `Costs exceed sales (${prof.netMarginPct}% margin)`
            : `Take-home profit (${prof.netMarginPct}% margin)`,
        },
        {
          name: "Product Cost",
          value: Number.parseFloat(prof.cogs),
          description: "Item buying cost locked at checkout",
        },
        {
          name: "Marketing & Ads Expenses",
          value: Number.parseFloat(prof.adSpend),
          description: "Facebook, Google & campaign ad spend",
        },
        {
          name: "Shipping Loss",
          value: Number.parseFloat(prof.deliveryLoss),
          description: `Subsidized delivery + ${prof.rtoCount} returned (RTO) parcel(s)`,
        },
        {
          name: "Discounts & Reward Coins",
          value: discountAndCoins,
          description: `Promo: ৳${prof.discounts} · Coins: ৳${prof.coinRedemptionValue} (${prof.totalCoinsRedeemed ?? 0} coins)`,
        },
      ],
    };
  }, [overview, donutMode, rangePreset, customStart, customEnd]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            layoutId="analytics-date-range"
            value={rangePreset}
            onChange={setRangePreset}
            items={[
              { value: "7", label: "7 Days" },
              { value: "30", label: "30 Days" },
              { value: "90", label: "90 Days" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {rangePreset === "custom" ? (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                className="h-8 w-36 text-xs"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <span className="text-xs text-muted-foreground">→</span>
              <Input
                type="date"
                className="h-8 w-36 text-xs"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <InteractiveInsightDonut
        title={donutConfig.title}
        subtitle={donutConfig.subtitle}
        centerLabel={donutConfig.centerLabel}
        showCurrency={donutConfig.showCurrency}
        currencySymbol="৳"
        anchorCard={donutConfig.anchorCard}
        data={donutConfig.data}
        headerRight={
          <SegmentedTabs
            layoutId="analytics-donut-mode"
            value={donutMode}
            onChange={setDonutMode}
            items={[
              { value: "profit", label: "Profit & Cost" },
              { value: "channels", label: "UTM Channels" },
              { value: "funnel", label: "Funnel Mix" },
            ]}
          />
        }
      />

      <FunnelAnalyticsPanel
        funnel={overview?.funnel ?? []}
        attributedWindows={overview?.attributedWindows ?? []}
        dailyTrend={overview?.dailyTrend ?? []}
      />

      {/* Merchandising, Category & Offer Performance Leaderboards */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Top Products Leaderboard */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Top Products</CardTitle>
            <SegmentedTabs
              layoutId="top-products-sort"
              value={productSort}
              onChange={setProductSort}
              items={[
                { value: "unitsSold", label: "Most Sold" },
                { value: "profit", label: "Highest Profit" },
                { value: "revenue", label: "Revenue" },
                { value: "views", label: "Views" },
              ]}
            />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(overview?.topProducts ?? []).length === 0 ? (
              <p className="py-4 text-center text-muted-foreground">
                No product performance data in this period.
              </p>
            ) : (
              [...(overview?.topProducts ?? [])]
                .sort((a, b) => b[productSort] - a[productSort])
                .slice(0, 6)
                .map((item, idx) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-[10.5px] font-semibold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {item.productTitle}
                        </p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {item.unitsSold} sold · {item.orderCount} orders ·{" "}
                          {item.views} views
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-mono font-semibold text-foreground">
                        {productSort === "unitsSold"
                          ? `${item.unitsSold} units`
                          : productSort === "profit"
                            ? `৳${item.profit.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
                            : productSort === "views"
                              ? `${item.views} views`
                              : `৳${item.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
                      </p>
                      <p className="text-[10.5px] text-emerald-700 dark:text-emerald-300">
                        Profit: ৳
                        {item.profit.toLocaleString("en-US", {
                          maximumFractionDigits: 0,
                        })}
                      </p>
                    </div>
                  </div>
                ))
            )}
          </CardContent>
        </Card>

        {/* Top Categories Leaderboard */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Top Categories</CardTitle>
            <SegmentedTabs
              layoutId="top-categories-sort"
              value={categorySort}
              onChange={setCategorySort}
              items={[
                { value: "revenue", label: "Sales" },
                { value: "orderCount", label: "Orders" },
                { value: "unitsSold", label: "Units" },
                { value: "views", label: "Views" },
              ]}
            />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(overview?.topCategories ?? []).length === 0 ? (
              <p className="py-4 text-center text-muted-foreground">
                No category performance data in this period.
              </p>
            ) : (
              [...(overview?.topCategories ?? [])]
                .sort((a, b) => b[categorySort] - a[categorySort])
                .slice(0, 6)
                .map((cat, idx) => (
                  <div
                    key={cat.categoryId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-[10.5px] font-semibold text-muted-foreground">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {cat.categoryName}
                        </p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {cat.orderCount} orders · {cat.unitsSold} units ·{" "}
                          {cat.views} views
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-foreground">
                      {categorySort === "revenue"
                        ? `৳${cat.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
                        : categorySort === "orderCount"
                          ? `${cat.orderCount} orders`
                          : categorySort === "unitsSold"
                            ? `${cat.unitsSold} units`
                            : `${cat.views} views`}
                    </span>
                  </div>
                ))
            )}
          </CardContent>
        </Card>

        {/* Offers & Coupons Performance */}
        <Card className="lg:col-span-12">
          <CardHeader>
            <CardTitle>Offer &amp; Coupon Performance</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2 text-xs">
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                Active Offers ({overview?.offerSummary?.length ?? 0})
              </p>
              {(overview?.offerSummary ?? []).length === 0 ? (
                <p className="text-muted-foreground">No offers configured yet.</p>
              ) : (
                (overview?.offerSummary ?? []).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3 py-2"
                  >
                    <div>
                      <span className="font-medium text-foreground">
                        {o.title}
                      </span>
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        {o.offerType.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="success">{o.discountLabel}</Badge>
                      <Badge variant={o.isActive ? "secondary" : "warning"}>
                        {o.isActive ? "Active" : "Paused"}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-[11px] text-muted-foreground">
                Coupon Redemptions ({overview?.couponPerformance?.length ?? 0})
              </p>
              {(overview?.couponPerformance ?? []).length === 0 ? (
                <p className="text-muted-foreground">No coupons configured yet.</p>
              ) : (
                (overview?.couponPerformance ?? []).map((c) => (
                  <div
                    key={c.code}
                    className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3 py-2 tabular-nums"
                  >
                    <div>
                      <span className="font-mono font-semibold text-foreground">
                        {c.code}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        {c.discountLabel} off · {c.lifetimeUsed} total uses
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-semibold text-foreground">
                        ৳{c.periodRevenue.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                      </span>
                      <span className="ml-1.5 text-[11px] text-muted-foreground">
                        ({c.periodOrders} orders)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Log Daily Ad Spend</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddSpend} className="space-y-3">
              <Input
                type="date"
                required
                value={spendForm.spendDate}
                onChange={(e) =>
                  setSpendForm({ ...spendForm, spendDate: e.target.value })
                }
              />
              <Input
                required
                placeholder="Channel / utm_source (e.g. facebook, google)"
                value={spendForm.channel}
                onChange={(e) =>
                  setSpendForm({ ...spendForm, channel: e.target.value })
                }
              />
              <Input
                placeholder="Campaign Name (optional)"
                value={spendForm.campaignName}
                onChange={(e) =>
                  setSpendForm({ ...spendForm, campaignName: e.target.value })
                }
              />
              <Input
                required
                type="number"
                step="0.01"
                placeholder="Amount (৳)"
                value={spendForm.amount}
                onChange={(e) =>
                  setSpendForm({ ...spendForm, amount: e.target.value })
                }
              />
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" /> Log Ad Spend
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Recent Ad Spend Logs ({adLogs.length})</CardTitle>
              <p className="text-xs tabular-nums text-muted-foreground">
                Total in view: ৳
                {adLogs
                  .reduce((sum, l) => sum + Number.parseFloat(l.amount || "0"), 0)
                  .toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
              </p>
            </div>
            <SegmentedTabs
              layoutId="ad-spend-range"
              value={adSpendRange}
              onChange={setAdSpendRange}
              items={[
                { value: "7", label: "7D" },
                { value: "30", label: "30D" },
                { value: "90", label: "90D" },
                { value: "all", label: "View All" },
              ]}
            />
          </CardHeader>
          <CardContent className="max-h-[340px] space-y-2 overflow-y-auto text-xs">
            {adLogs.length === 0 ? (
              <p className="text-muted-foreground">No ad spend entries yet.</p>
            ) : (
              adLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-muted-foreground">{log.spendDate}</span>
                    <Badge variant="secondary">{log.channel}</Badge>
                    {log.campaignName ? (
                      <span className="text-foreground">{log.campaignName}</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-foreground">৳{log.amount}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={async () => {
                        await adminFetch(`/api/admin/ad-spend/${log.id}`, {
                          method: "DELETE",
                        });
                        await load();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
