"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export interface SegmentedTabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId = "segmented-tabs",
  className,
}: {
  items: Array<SegmentedTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-full border border-border/60 bg-secondary p-1",
        className
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(item.value)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 450, damping: 35 }}
                className="absolute inset-0 rounded-full bg-card shadow-2xs ring-1 ring-border/70 dark:bg-[#1e222b] dark:ring-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
              />
            ) : null}
            <span className="relative z-10">{item.label}</span>
            {item.count !== undefined ? (
              <span
                className={cn(
                  "relative z-10 rounded-full px-1.5 py-0.2 text-[10.5px] tabular-nums",
                  active
                    ? "bg-secondary text-foreground dark:bg-white/10"
                    : "bg-card/60 text-muted-foreground dark:bg-white/[0.05]"
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
