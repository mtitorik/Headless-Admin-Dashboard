"use client";

import * as React from "react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import {
  formatCompactMoney,
  type WishlistSummaryData,
} from "@/components/admin/overview/overview-types";

interface ProductFunnelRow {
  productId: string;
  productTitle: string;
  impressions: number;
  views: number;
  wishlists: number;
  cartAdds: number;
  purchases: number;
  viewToPurchasePct: number;
}

export function ProductWishlistIntentTable({
  sym = "৳",
  productFunnel,
  wishlistSummary,
}: {
  sym?: string;
  productFunnel: ProductFunnelRow[];
  wishlistSummary?: WishlistSummaryData;
}) {
  const [filter, setFilter] = React.useState<
    "all" | "most_wishlisted" | "low_conv"
  >("all");

  const wishlistByProduct = React.useMemo(() => {
    const map = new Map<
      string,
      { wishlistCount: number; price: number; availableQty: number }
    >();
    for (const item of wishlistSummary?.topProducts ?? []) {
      map.set(item.productId, {
        wishlistCount: item.wishlistCount,
        price: item.price,
        availableQty: item.availableQty,
      });
    }
    return map;
  }, [wishlistSummary]);

  const rows = React.useMemo(() => {
    const merged = [...productFunnel];
    const existingIds = new Set(merged.map((r) => r.productId));
    for (const wl of wishlistSummary?.topProducts ?? []) {
      if (!existingIds.has(wl.productId)) {
        merged.push({
          productId: wl.productId,
          productTitle: wl.productTitle,
          impressions: 0,
          views: 0,
          wishlists: wl.wishlistCount,
          cartAdds: 0,
          purchases: wl.periodPurchases,
          viewToPurchasePct: 0,
        });
      }
    }

    if (filter === "most_wishlisted") {
      return merged
        .sort((a, b) => {
          const aw = Math.max(
            a.wishlists,
            wishlistByProduct.get(a.productId)?.wishlistCount ?? 0
          );
          const bw = Math.max(
            b.wishlists,
            wishlistByProduct.get(b.productId)?.wishlistCount ?? 0
          );
          return bw - aw;
        })
        .slice(0, 10);
    }

    if (filter === "low_conv") {
      return merged
        .filter((r) => r.views >= 5 || r.wishlists >= 2)
        .sort((a, b) => a.viewToPurchasePct - b.viewToPurchasePct || b.views - a.views)
        .slice(0, 10);
    }

    return merged.slice(0, 10);
  }, [productFunnel, wishlistSummary, wishlistByProduct, filter]);

  return (
    <Card className="col-span-1 md:col-span-6 xl:col-span-12">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Wishlist &amp; High-Intent Product Funnel</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Spot products with strong views or wishlist saves that aren&apos;t converting into orders
          </p>
        </div>
        <SegmentedTabs
          layoutId="analytics-product-intent-filter"
          value={filter}
          onChange={setFilter}
          items={[
            { value: "all", label: "Top Traffic" },
            { value: "most_wishlisted", label: "Most Wishlisted" },
            { value: "low_conv", label: "High Intent / Low Conv." },
          ]}
        />
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No product funnel or wishlist events recorded in this period.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="whitespace-nowrap py-2 pr-3 font-medium">Product</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">Views</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">Wishlists</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">Cart Adds</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">Purchases</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-medium">View → Buy</th>
                  <th className="whitespace-nowrap py-2 pl-2 text-right font-medium">Stock / Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular-nums">
                {rows.map((r) => {
                  const wlInfo = wishlistByProduct.get(r.productId);
                  const savedTotal = Math.max(
                    r.wishlists,
                    wlInfo?.wishlistCount ?? 0
                  );
                  return (
                    <tr key={r.productId} className="admin-row-hover">
                      <td className="max-w-[260px] truncate py-2.5 pr-3 font-medium text-foreground">
                        {r.productTitle}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-muted-foreground">
                        {r.views.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                        {savedTotal.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-muted-foreground">
                        {r.cartAdds.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono font-semibold text-foreground">
                        {r.purchases.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono">
                        <Badge
                          variant={
                            r.viewToPurchasePct >= 3
                              ? "success"
                              : r.viewToPurchasePct > 0
                                ? "secondary"
                                : "warning"
                          }
                        >
                          {r.viewToPurchasePct}%
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-2 text-right font-mono text-muted-foreground">
                        {wlInfo ? (
                          <span>
                            {formatCompactMoney(wlInfo.price, sym)} ·{" "}
                            <span
                              className={
                                wlInfo.availableQty <= 0
                                  ? "font-semibold text-rose-600 dark:text-rose-400"
                                  : "text-foreground"
                              }
                            >
                              {wlInfo.availableQty <= 0
                                ? "OOS"
                                : `${wlInfo.availableQty} qty`}
                            </span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
