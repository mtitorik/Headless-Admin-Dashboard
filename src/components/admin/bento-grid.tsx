"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type MdSpan = 2 | 3 | 4 | 6;
type XlSpan = 3 | 4 | 5 | 6 | 7 | 8 | 12;

const MD_SPAN_CLASS: Record<MdSpan, string> = {
  2: "md:col-span-2",
  3: "md:col-span-3",
  4: "md:col-span-4",
  6: "md:col-span-6",
};

const XL_SPAN_CLASS: Record<XlSpan, string> = {
  3: "xl:col-span-3",
  4: "xl:col-span-4",
  5: "xl:col-span-5",
  6: "xl:col-span-6",
  7: "xl:col-span-7",
  8: "xl:col-span-8",
  12: "xl:col-span-12",
};

export function BentoGrid({
  children,
  density = "standard",
  className,
}: {
  children: React.ReactNode;
  density?: "standard" | "compact";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12",
        density === "compact" ? "gap-3" : "gap-4",
        className
      )}
    >
      {children}
    </div>
  );
}

export function BentoBox({
  children,
  colSpan,
  rowSpan,
  title,
  subtitle,
  icon: Icon,
  headerAction,
  interactive = false,
  className,
  bodyClassName,
}: {
  children: React.ReactNode;
  colSpan?: { md?: MdSpan; xl?: XlSpan };
  rowSpan?: 1 | 2;
  title?: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  headerAction?: React.ReactNode;
  interactive?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "@container col-span-1 flex flex-col justify-between rounded-2xl border border-border bg-card text-card-foreground shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]",
        colSpan?.md ? MD_SPAN_CLASS[colSpan.md] : "md:col-span-6",
        colSpan?.xl ? XL_SPAN_CLASS[colSpan.xl] : "xl:col-span-6",
        rowSpan === 2 && "xl:row-span-2",
        interactive &&
          "transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-md dark:hover:border-white/15",
        className
      )}
    >
      {title || headerAction ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/75 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            {Icon ? (
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                <Icon className="size-3.5" />
              </div>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <h2 className="truncate text-sm font-semibold text-foreground">
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <p className="truncate text-[11px] text-muted-foreground">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          {headerAction ? (
            <div className="flex shrink-0 items-center gap-2">{headerAction}</div>
          ) : null}
        </div>
      ) : null}

      <div className={cn("min-h-0 flex-1 p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
