"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ReceiptText } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import type { RecentOrderItem } from "./overview-types";

export function RecentOrdersBox({
  sym,
  orders,
}: {
  sym: string;
  orders: RecentOrderItem[];
}) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-[clamp(12px,3cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ReceiptText className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            Recent Orders
          </h2>
        </div>
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          All Orders <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {orders.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          No orders recorded yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 text-xs @lg:grid-cols-2 @4xl:grid-cols-3">
          {orders.map((order) => (
            <Link
              key={order.id}
              href={`/admin/orders?search=${encodeURIComponent(order.orderNumber)}`}
              className="group flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5 transition-colors hover:bg-secondary/65"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-foreground">
                    {order.orderNumber}
                  </span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                    {order.paymentMethod}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {order.customerName} · {order.customerPhone}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 tabular-nums">
                <span className="font-mono font-semibold text-foreground">
                  {sym}
                  {Number(order.totalAmount).toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}
                </span>
                <StatusBadge status={order.orderStatus} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
