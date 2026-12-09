"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { AttentionItem } from "./overview-types";

export function ActionQueueBox({
  loading,
  items,
  density = "standard",
  onIntrinsicHeightChange,
}: {
  loading: boolean;
  items: AttentionItem[];
  density?: "standard" | "compact";
  onIntrinsicHeightChange?: (heightPx: number) => void;
}) {
  const innerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (loading || !onIntrinsicHeightChange) return;
    const el = innerRef.current;
    if (!el) return;

    const padY = items.length === 0 ? 22 : density === "compact" ? 30 : 42;
    const report = () => {
      const h = Math.ceil(el.getBoundingClientRect().height + padY);
      if (h > 0) onIntrinsicHeightChange(h);
    };

    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, items.length, density, onIntrinsicHeightChange]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground">
        Loading operational queue...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex items-center rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
        <div
          ref={innerRef}
          className="flex w-full items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2 text-foreground">
            <CheckCircle2 className="size-3.5 text-emerald-500" />
            All operations clear — nothing pending.
          </span>
          <Link
            href="/admin/analytics"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Analytics <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
      <div ref={innerRef}>
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Action Queue</h2>
          <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
            {items.length} active
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 text-xs @sm:grid-cols-2 @lg:grid-cols-4">
          {items.map((item) => {
            const categoryLabel =
              item.severity === "critical"
                ? "URGENT"
                : item.severity === "high"
                  ? "DISPATCH"
                  : "STOCK / PROMO";
            const actionColor =
              item.severity === "critical"
                ? "text-rose-600 dark:text-rose-400"
                : item.severity === "high"
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-foreground";

            return (
              <Link
                key={item.id}
                href={item.href}
                className="group flex flex-col justify-between rounded-xl border border-border/70 bg-secondary/35 p-3.5 transition-colors hover:bg-secondary/60"
              >
                <div>
                  <p className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                    {categoryLabel}
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-snug text-foreground">
                    {item.title}
                  </p>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-muted-foreground">
                    {item.detail}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 font-medium ${actionColor}`}
                  >
                    {item.actionLabel}
                    <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
