"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function TopPerformersBox({
  sym,
  mostSold,
  highestProfit,
  topCategory,
}: {
  sym: string;
  mostSold?: { productTitle: string; unitsSold: number; revenue: number };
  highestProfit?: { productTitle: string; profit: number };
  topCategory?: { categoryName: string; revenue: number; orderCount: number };
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Top Performers</h2>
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
            {topCategory?.categoryName ?? "—"}
          </p>
          <p className="mt-0.5 tabular-nums text-muted-foreground">
            {topCategory
              ? `${sym}${topCategory.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 })} · ${topCategory.orderCount} orders`
              : "No category orders yet"}
          </p>
        </div>
      </div>
    </div>
  );
}
