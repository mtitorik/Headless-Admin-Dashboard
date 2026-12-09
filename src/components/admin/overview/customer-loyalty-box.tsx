"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert, Users, Wallet } from "lucide-react";
import { formatCompactMoney, type CustomerLoyaltyData } from "./overview-types";

export function CustomerLoyaltyBox({
  sym,
  customerLoyalty,
}: {
  sym: string;
  customerLoyalty?: CustomerLoyaltyData;
}) {
  const flagged =
    (customerLoyalty?.watchFlagCount ?? 0) +
    (customerLoyalty?.blockedFlagCount ?? 0);

  return (
    <section className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-[clamp(12px,4cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Users className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />
          <h2 className="truncate text-sm font-semibold text-foreground">
            Customer &amp; Loyalty
          </h2>
        </div>
        <Link
          href="/admin/wallets"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Wallets <ArrowRight className="size-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2 text-xs tabular-nums @xs:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Total Customers
          </p>
          <p className="mt-1 truncate font-mono text-base font-semibold text-foreground">
            {(customerLoyalty?.totalCustomers ?? 0).toLocaleString()}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-emerald-600 dark:text-emerald-400">
            +{customerLoyalty?.newCustomersInPeriod ?? 0} new in period
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Returning Buyers
          </p>
          <p className="mt-1 truncate font-mono text-base font-semibold text-foreground">
            {(customerLoyalty?.returningBuyersInPeriod ?? 0).toLocaleString()}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            Ordered again in period
          </p>
        </div>
      </div>

      <div className="space-y-2 text-xs tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-xl border border-border/70 bg-secondary/30 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Wallet className="size-3.5 shrink-0 text-sky-500" /> Store Credit Liability
          </span>
          <span className="font-mono font-semibold text-foreground">
            {formatCompactMoney(
              customerLoyalty?.totalStoreCreditLiability ?? 0,
              sym
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-xl border border-border/70 bg-secondary/30 px-3 py-2">
          <span className="text-muted-foreground">
            Reward Coins ({customerLoyalty?.walletsWithBalance ?? 0} wallets)
          </span>
          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
            {(customerLoyalty?.totalRewardCoinsLiability ?? 0).toLocaleString()}{" "}
            coins
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-xl border border-border/70 bg-secondary/30 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <ShieldAlert
              className={`size-3.5 shrink-0 ${flagged > 0 ? "text-rose-500" : "text-emerald-500"}`}
            />{" "}
            Risk Watch / Blocked
          </span>
          <span className="font-mono font-medium text-foreground">
            {customerLoyalty?.watchFlagCount ?? 0} watch ·{" "}
            <span
              className={
                (customerLoyalty?.blockedFlagCount ?? 0) > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : ""
              }
            >
              {customerLoyalty?.blockedFlagCount ?? 0} blocked
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}
