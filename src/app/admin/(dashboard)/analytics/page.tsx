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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
            Anti-Bot Funnel &amp; Net Profit Analytics
          </h1>
          <p className="text-[13.5px] text-muted-foreground">
            Bot-filtered storefront funnel, logged-in vs. guest retention, and Net Profit (Sales − Product Cost − Shipping Loss − Marketing &amp; Ads).
          </p>
        </div>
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
