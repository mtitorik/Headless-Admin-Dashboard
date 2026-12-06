import * as React from "react";
import { cn } from "@/lib/utils";

export function KpiBentoCard({
  label,
  value,
  subtext,
  delta,
  deltaTone = "neutral",
  icon: Icon,
  highlight = false,
  className,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "warning" | "neutral";
  icon?: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
  className?: string;
}) {
  const deltaStyles = {
    positive:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/25",
    negative:
      "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/25",
    warning:
      "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25",
    neutral:
      "bg-secondary text-muted-foreground border-border dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10",
  }[deltaTone];

  return (
    <div
      className={cn(
        "group flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-md dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)] dark:hover:border-white/15",
        highlight && "ring-1 ring-emerald-500/25 dark:ring-emerald-400/20",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13.5px] font-medium text-muted-foreground">
          {label}
        </span>
        {Icon ? (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground transition-transform duration-200 group-hover:scale-105 group-hover:text-foreground dark:bg-white/[0.05] dark:ring-1 dark:ring-white/[0.07]">
            <Icon className="size-4" />
          </div>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <p className="text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
            {value}
          </p>
          {delta ? (
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
                deltaStyles
              )}
            >
              {delta}
            </span>
          ) : null}
        </div>
        {subtext ? (
          <p className="truncate text-xs text-muted-foreground">{subtext}</p>
        ) : null}
      </div>
    </div>
  );
}
