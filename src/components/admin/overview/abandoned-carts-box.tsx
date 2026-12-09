"use client";

import * as React from "react";
import { ShoppingCart } from "lucide-react";
import { formatCompactMoney, type CartSummaryData } from "./overview-types";

export function AbandonedCartsBox({
  sym,
  cartSummary,
}: {
  sym: string;
  cartSummary?: CartSummaryData;
}) {
  const abandoned = cartSummary?.abandonedCarts ?? 0;
  const active = cartSummary?.activeCarts ?? 0;
  const totalCarts = abandoned + active;
  const abandonedPct =
    totalCarts > 0 ? Math.round((abandoned / totalCarts) * 100) : 0;

  return (
    <section className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-[clamp(12px,4cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShoppingCart className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <h2 className="truncate text-sm font-semibold text-foreground">
            Abandoned Carts
          </h2>
        </div>
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
          {abandonedPct}% idle
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 text-xs tabular-nums @xs:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Unrecovered Value
          </p>
          <p className="mt-1 truncate font-mono text-base font-semibold text-amber-700 dark:text-amber-300">
            {formatCompactMoney(cartSummary?.abandonedValue ?? 0, sym)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {abandoned} cart{abandoned === 1 ? "" : "s"} (&gt;1h idle)
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="truncate text-[10.5px] uppercase tracking-wider text-muted-foreground">
            Active Now
          </p>
          <p className="mt-1 truncate font-mono text-base font-semibold text-foreground">
            {formatCompactMoney(cartSummary?.activeValue ?? 0, sym)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {active} active · {cartSummary?.totalCartItems ?? 0} items
          </p>
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
          Top Abandoned Products
        </p>
        {(cartSummary?.topAbandonedProducts ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-4 text-center text-muted-foreground">
            No abandoned carts right now.
          </p>
        ) : (
          (cartSummary?.topAbandonedProducts ?? []).slice(0, 4).map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-secondary/25 px-2.5 py-1.5"
            >
              <span className="truncate font-medium text-foreground">
                {item.productTitle}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                {item.qty}× · {formatCompactMoney(item.value, sym)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
