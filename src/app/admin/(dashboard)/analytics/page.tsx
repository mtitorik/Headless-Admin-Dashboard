"use client";

import * as React from "react";
import { Plus, Trash2, TrendingUp } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

interface AnalyticsOverview {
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
  attributedWindows: Array<{
    intentStage: string;
    intentActors: number;
    converted7d: number;
    converted30d: number;
    rate7dPct: number;
    rate30dPct: number;
  }>;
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
  const [days, setDays] = React.useState(30);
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
      const [ov, logs] = await Promise.all([
        adminFetch<AnalyticsOverview>(`/api/admin/analytics/overview?days=${days}`),
        adminFetch<AdSpendLog[]>("/api/admin/ad-spend"),
      ]);
      setOverview(ov);
      setAdLogs(logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    }
  }, [days]);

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

  const p = overview?.profitability;
  const maxFunnel = Math.max(
    1,
    ...(overview?.funnel.map((f) => f.totalCount) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Anti-Bot Funnel &amp; Net Profit Analytics
          </h1>
          <p className="text-sm text-zinc-500">
            Bot-filtered 30m-deduplicated storefront funnel, logged-in vs. guest retention, and true Net Profit (Revenue − COGS − Delivery Loss − Ad Spend).
          </p>
        </div>
        <Select
          className="w-36"
          value={String(days)}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value="7">Last 7 Days</option>
          <option value="30">Last 30 Days</option>
          <option value="90">Last 90 Days</option>
        </Select>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      {p ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="border-b-0 pb-1">
              <CardTitle className="text-xs text-zinc-500">Net Revenue</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-xl font-semibold text-zinc-950">৳{p.netRevenue}</p>
              <p className="text-[11px] text-zinc-500">
                {p.orderCount} orders · {p.rtoCount} RTO
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b-0 pb-1">
              <CardTitle className="text-xs text-zinc-500">COGS (Snapshotted)</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-xl font-semibold text-zinc-950">৳{p.cogs}</p>
              <p className="text-[11px] text-zinc-500">From order_items snapshots</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b-0 pb-1">
              <CardTitle className="text-xs text-zinc-500">Delivery Loss</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-xl font-semibold text-amber-700">৳{p.deliveryLoss}</p>
              <p className="text-[11px] text-zinc-500">Subsidized + RTO shipping</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b-0 pb-1">
              <CardTitle className="text-xs text-zinc-500">Ad Spend</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-xl font-semibold text-zinc-950">৳{p.adSpend}</p>
              <p className="text-[11px] text-zinc-500">Logged campaigns</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b-0 pb-1">
              <CardTitle className="flex items-center gap-1 text-xs text-zinc-500">
                <TrendingUp className="h-3.5 w-3.5" /> Net Profit
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p
                className={`text-xl font-semibold ${
                  Number(p.netProfit) >= 0 ? "text-emerald-700" : "text-red-600"
                }`}
              >
                ৳{p.netProfit}
              </p>
              <p className="text-[11px] text-zinc-500">Margin: {p.netMarginPct}%</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Retention Funnel (Logged-In vs. Guest)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {(overview?.funnel ?? []).map((step) => {
              const pct = Math.round((step.totalCount / maxFunnel) * 100);
              return (
                <div key={step.stage} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-zinc-900">
                      {step.stage}
                    </span>
                    <span className="text-zinc-600">
                      Total <strong>{step.totalCount}</strong> (User:{" "}
                      {step.loggedInCount} · Guest: {step.guestCount}) · Conv:{" "}
                      <strong>{step.stepConversionPct}%</strong>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-zinc-900 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>7-Day &amp; 30-Day Attributed Conversion Windows</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-zinc-50 text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Intent Stage</th>
                  <th className="px-4 py-2.5 text-right">Actors</th>
                  <th className="px-4 py-2.5 text-right">7d Conv</th>
                  <th className="px-4 py-2.5 text-right">30d Conv</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(overview?.attributedWindows ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                      No funnel events recorded in this period.
                    </td>
                  </tr>
                ) : (
                  overview!.attributedWindows.map((w) => (
                    <tr key={w.intentStage}>
                      <td className="px-4 py-2.5 font-mono font-medium text-zinc-900">
                        {w.intentStage}
                      </td>
                      <td className="px-4 py-2.5 text-right">{w.intentActors}</td>
                      <td className="px-4 py-2.5 text-right">
                        {w.converted7d} ({w.rate7dPct}%)
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {w.converted30d} ({w.rate30dPct}%)
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent Ad Spend Logs ({adLogs.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {adLogs.length === 0 ? (
              <p className="text-zinc-500">No ad spend entries yet.</p>
            ) : (
              adLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">{log.spendDate}</span>
                    <Badge variant="secondary">{log.channel}</Badge>
                    {log.campaignName ? (
                      <span className="text-zinc-700">{log.campaignName}</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-zinc-950">৳{log.amount}</span>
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
                      <Trash2 className="h-3.5 w-3.5 text-zinc-500" />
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
