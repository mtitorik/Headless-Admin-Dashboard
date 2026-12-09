"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function LowStockWatchlistBox({
  activeStockLocks,
  pendingOperations,
}: {
  activeStockLocks: number;
  pendingOperations: number;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          Inventory &amp; Stock Locks
        </h2>
        <Link
          href="/admin/catalog?tab=products&low_stock=1"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Manage <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 text-xs @xs:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-secondary/40 p-3">
          <p className="text-[11px] text-muted-foreground">Active Stock Locks</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {activeStockLocks}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-secondary/40 p-3">
          <p className="text-[11px] text-muted-foreground">Pending Operations</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {pendingOperations}
          </p>
        </div>
      </div>
    </div>
  );
}
