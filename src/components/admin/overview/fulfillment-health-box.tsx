"use client";

import * as React from "react";
import { RollingNumber } from "@/components/admin/rolling-number";
import { StatusBadge } from "@/components/admin/status-badge";

export function FulfillmentHealthBox({
  deliverySuccessPct,
  rtoRatePct,
  repeatBuyerPct,
}: {
  deliverySuccessPct: number;
  rtoRatePct: number;
  repeatBuyerPct: number;
}) {
  return (
    <div className="flex flex-col justify-between gap-[clamp(8px,3cqh,20px)] rounded-xl border border-border bg-card p-[clamp(10px,4cqw,20px)] shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div>
        <h2 className="text-[clamp(12px,4cqw,14px)] font-semibold text-foreground">
          Fulfillment &amp; Retention Health
        </h2>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-1">
        <div className="relative flex size-[clamp(74px,min(38cqw,38cqh),160px)] items-center justify-center rounded-full border-[clamp(6px,3cqw,11px)] border-secondary">
          <div className="text-center">
            <p className="text-[clamp(15px,7.5cqw,26px)] font-semibold tracking-tight tabular-nums text-foreground">
              <RollingNumber value={`${deliverySuccessPct}%`} />
            </p>
            <p className="text-[clamp(9px,3cqw,11px)] text-muted-foreground">
              Delivery Rate
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
          <span className="text-muted-foreground">Delivery Success</span>
          <StatusBadge status="delivered" label={`${deliverySuccessPct}%`} />
        </div>
        <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
          <span className="text-muted-foreground">RTO Return Rate</span>
          <StatusBadge
            status={rtoRatePct > 15 ? "rto" : "in_stock"}
            label={`${rtoRatePct}%`}
          />
        </div>
        <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
          <span className="text-muted-foreground">Repeat Phone Buyers</span>
          <StatusBadge status="confirmed" label={`${repeatBuyerPct}%`} />
        </div>
      </div>
    </div>
  );
}
