"use client";

import * as React from "react";
import {
  formatCompactMoney,
  type OrderBreakdownData,
  type WishlistSummaryData,
} from "@/components/admin/overview/overview-types";

export function UnitEconomicsStrip({
  sym = "৳",
  profitability,
  orderBreakdown,
  wishlistSummary,
}: {
  sym?: string;
  profitability?: {
    orderCount: number;
    rtoCount: number;
    grossRevenue: string;
    cogs: string;
    deliveryLoss: string;
    adSpend: string;
    netProfit: string;
    netMarginPct: number;
  };
  orderBreakdown?: OrderBreakdownData;
  wishlistSummary?: WishlistSummaryData;
}) {
  const orders = profitability?.orderCount ?? 0;
  const gross = Number.parseFloat(profitability?.grossRevenue ?? "0");
  const cogs = Number.parseFloat(profitability?.cogs ?? "0");
  const adSpend = Number.parseFloat(profitability?.adSpend ?? "0");
  const delLoss = Number.parseFloat(profitability?.deliveryLoss ?? "0");
  const netProfit = Number.parseFloat(profitability?.netProfit ?? "0");

  const aov = orderBreakdown?.aov ?? (orders > 0 ? gross / orders : 0);
  const profitPerOrder = orders > 0 ? netProfit / orders : 0;
  const grossMarginPct = gross > 0 ? ((gross - cogs) / gross) * 100 : 0;
  const netMarginPct = profitability?.netMarginPct ?? 0;
  const blendedRoas = adSpend > 0 ? gross / adSpend : null;
  const blendedCpa = orders > 0 && adSpend > 0 ? adSpend / orders : 0;
  const delLossPerOrder =
    orders + (profitability?.rtoCount ?? 0) > 0
      ? delLoss / (orders + (profitability?.rtoCount ?? 0))
      : 0;

  const cards = [
    {
      label: "Avg Order Value",
      value: formatCompactMoney(aov, sym),
      sub: `${orders} completed order${orders === 1 ? "" : "s"}`,
      tone: "text-foreground",
    },
    {
      label: "Net Profit / Order",
      value: `${profitPerOrder < 0 ? "-" : ""}${formatCompactMoney(Math.abs(profitPerOrder), sym)}`,
      sub: `Total ${netProfit < 0 ? "-" : ""}${formatCompactMoney(Math.abs(netProfit), sym)}`,
      tone:
        profitPerOrder >= 0
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400",
    },
    {
      label: "Gross vs. Net Margin",
      value: `${grossMarginPct.toFixed(1)}% / ${netMarginPct.toFixed(1)}%`,
      sub: `COGS ${formatCompactMoney(cogs, sym)}`,
      tone: "text-foreground",
    },
    {
      label: "Blended ROAS / CPA",
      value: blendedRoas !== null ? `${blendedRoas.toFixed(2)}x` : "—",
      sub:
        adSpend > 0
          ? `CPA ${formatCompactMoney(blendedCpa, sym)} · Ads ${formatCompactMoney(adSpend, sym)}`
          : "No ad spend logged",
      tone: "text-foreground",
    },
    {
      label: "Delivery Loss / Order",
      value: formatCompactMoney(delLossPerOrder, sym),
      sub: `${profitability?.rtoCount ?? 0} RTO · ${formatCompactMoney(delLoss, sym)} total`,
      tone:
        delLoss > 0
          ? "text-amber-700 dark:text-amber-300"
          : "text-foreground",
    },
    {
      label: "Wishlist Potential",
      value: formatCompactMoney(wishlistSummary?.potentialRevenue ?? 0, sym),
      sub: `${wishlistSummary?.totalItems ?? 0} saved · ${wishlistSummary?.conversionRate7dPct ?? 0}% 7d conv`,
      tone: "text-rose-600 dark:text-rose-400",
    },
  ];

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
      {cards.map((c) => (
        <div
          key={c.label}
          className="min-w-0 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]"
        >
          <p className="truncate text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {c.label}
          </p>
          <p
            className={`mt-1.5 truncate font-mono text-lg font-semibold tabular-nums ${c.tone}`}
          >
            {c.value}
          </p>
          <p className="mt-0.5 truncate text-[11px] tabular-nums text-muted-foreground">
            {c.sub}
          </p>
        </div>
      ))}
    </div>
  );
}
