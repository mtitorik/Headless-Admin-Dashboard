"use client";

import * as React from "react";
import { Check, GripVertical, Search, X } from "lucide-react";
import type { DashboardLayoutPreference } from "@/db/schema";
import {
  DASHBOARD_WIDGET_REGISTRY,
  type DashboardWidgetCategory,
  type DashboardWidgetMeta,
  type DashboardWidgetPreviewType,
} from "@/lib/dashboard-layout";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { Input } from "@/components/ui/input";

const CATEGORIES: Array<"All" | DashboardWidgetCategory> = [
  "All",
  "Performance",
  "Operations",
  "Audience Insights",
  "Financials",
  "Merchandising",
];

function WidgetPreviewThumbnail({ type }: { type: DashboardWidgetPreviewType }) {
  return (
    <div className="flex size-[88px] shrink-0 items-center justify-center rounded-xl border border-border/70 bg-secondary/45 p-2">
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-card p-2 shadow-2xs">
        {type === "donut" ? (
          <svg viewBox="0 0 64 64" className="size-14">
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="currentColor"
              className="text-secondary"
              strokeWidth="8"
            />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="#3b82f6"
              strokeWidth="8"
              strokeDasharray="78 132"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
            />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="#10b981"
              strokeWidth="8"
              strokeDasharray="24 132"
              strokeDashoffset="-84"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
            />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="8"
              strokeDasharray="14 132"
              strokeDashoffset="-113"
              strokeLinecap="round"
              transform="rotate(-90 32 32)"
            />
            <rect
              x="23"
              y="28"
              width="18"
              height="3"
              rx="1.5"
              className="fill-muted-foreground/40"
            />
            <rect
              x="26"
              y="34"
              width="12"
              height="2.5"
              rx="1.25"
              className="fill-muted-foreground/25"
            />
          </svg>
        ) : type === "kpi" ? (
          <div className="flex h-full w-full flex-col justify-between">
            <div className="space-y-1">
              <div className="h-1.5 w-8 rounded-full bg-muted-foreground/25" />
              <div className="h-1.5 w-11 rounded-full bg-muted-foreground/15" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <span className="font-mono text-[11px] font-bold tracking-tight text-foreground">
                  1,682
                </span>
                <span className="h-2 w-4 rounded-full bg-emerald-500" />
              </div>
              <div className="h-1 w-10 rounded-full bg-muted-foreground/20" />
            </div>
          </div>
        ) : type === "bars" ? (
          <svg viewBox="0 0 64 56" className="size-14">
            <rect
              x="8"
              y="26"
              width="12"
              height="22"
              rx="4"
              className="fill-muted-foreground/25"
            />
            <rect
              x="26"
              y="18"
              width="12"
              height="30"
              rx="4"
              className="fill-muted-foreground/35"
            />
            <rect
              x="44"
              y="10"
              width="12"
              height="38"
              rx="4"
              fill="#3b82f6"
            />
          </svg>
        ) : type === "trend" ? (
          <svg viewBox="0 0 64 56" className="size-14">
            <rect
              x="8"
              y="8"
              width="18"
              height="3"
              rx="1.5"
              className="fill-muted-foreground/30"
            />
            <rect
              x="8"
              y="14"
              width="26"
              height="2.5"
              rx="1.25"
              className="fill-muted-foreground/20"
            />
            <path
              d="M8,42 Q20,28 32,33 T56,20"
              fill="none"
              stroke="#ea580c"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="56" cy="20" r="2.8" fill="#ea580c" />
          </svg>
        ) : type === "funnel" ? (
          <svg viewBox="0 0 64 56" className="size-14">
            <rect x="8" y="10" width="48" height="7" rx="2.5" fill="#0ea5e9" opacity="0.9" />
            <rect x="13" y="21" width="38" height="7" rx="2.5" fill="#0ea5e9" opacity="0.7" />
            <rect x="18" y="32" width="28" height="7" rx="2.5" fill="#0ea5e9" opacity="0.5" />
            <rect x="23" y="43" width="18" height="7" rx="2.5" fill="#10b981" opacity="0.85" />
          </svg>
        ) : type === "pipeline" ? (
          <div className="flex h-full w-full flex-col justify-between py-0.5">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div className="w-1/3 bg-sky-500" />
              <div className="w-1/3 bg-emerald-500" />
              <div className="w-1/6 bg-amber-500" />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <div className="h-4 rounded bg-secondary/80" />
              <div className="h-4 rounded bg-secondary/80" />
              <div className="h-4 rounded bg-secondary/80" />
              <div className="h-4 rounded bg-secondary/80" />
            </div>
          </div>
        ) : type === "traffic" ? (
          <div className="flex h-full w-full flex-col justify-between py-0.5">
            <div className="flex items-center justify-between">
              <span className="size-2 rounded-full bg-emerald-500" />
              <div className="h-2 w-9 rounded-full bg-sky-500/30" />
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div className="h-full w-2/3 bg-sky-500" />
            </div>
            <div className="flex gap-1">
              <div className="h-3 flex-1 rounded bg-secondary/80" />
              <div className="h-3 flex-1 rounded bg-secondary/80" />
              <div className="h-3 flex-1 rounded bg-secondary/80" />
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col justify-between py-0.5">
            <div className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full bg-rose-500" />
              <div className="h-2 flex-1 rounded bg-muted-foreground/25" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full bg-amber-500" />
              <div className="h-2 flex-1 rounded bg-muted-foreground/25" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
              <div className="h-2 flex-1 rounded bg-muted-foreground/25" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AddWidgetDrawer({
  open,
  onClose,
  layoutPref,
  isDragging = false,
  onToggleWidget,
  onDragWidgetStart,
  onDragWidgetEnd,
}: {
  open: boolean;
  onClose: () => void;
  layoutPref: DashboardLayoutPreference;
  isDragging?: boolean;
  onToggleWidget: (id: string, currentlyVisible: boolean) => void;
  onDragWidgetStart: (meta: DashboardWidgetMeta) => void;
  onDragWidgetEnd: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<
    "All" | DashboardWidgetCategory
  >("All");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return DASHBOARD_WIDGET_REGISTRY.filter((meta) => {
      if (category !== "All" && meta.category !== category) return false;
      if (!q) return true;
      return (
        meta.title.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      size="md"
      title="Add Widget"
      subtitle="Select a widget or drag it onto your dashboard"
      dimmedForDrag={isDragging}
    >
      <div className="space-y-4">
        {/* Search + Category Filter Chips */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              className="pr-8 pl-9"
              placeholder="Search widgets by name, metric, or category..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear widget search"
                className="absolute top-2.5 right-2.5 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {cat === "All" ? "All Widgets" : `#${cat}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Widget Cards */}
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
            No widgets match your search.
          </p>
        ) : (
          <div className="space-y-3">
            {filtered.map((meta) => {
              const cfg = layoutPref.widgets.find((w) => w.id === meta.id);
              const isVisible = cfg ? !cfg.hidden : !meta.defaultHidden;

              return (
                <div
                  key={meta.id}
                  draggable={!isVisible}
                  onDragStart={(e) => {
                    if (isVisible) return;
                    e.dataTransfer.setData("text/plain", meta.id);
                    e.dataTransfer.effectAllowed = "copyMove";
                    onDragWidgetStart(meta);
                  }}
                  onDragEnd={onDragWidgetEnd}
                  className={`group flex items-stretch gap-3.5 rounded-2xl border p-3.5 transition-all ${
                    isVisible
                      ? "border-border/80 bg-secondary/20"
                      : "cursor-grab border-border bg-card shadow-2xs hover:border-foreground/20 hover:shadow-sm active:cursor-grabbing"
                  }`}
                >
                  <WidgetPreviewThumbnail type={meta.previewType} />

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {meta.title}
                        </h3>
                        {!isVisible ? (
                          <span
                            title="Drag onto dashboard"
                            className="hidden items-center gap-0.5 text-[10.5px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:inline-flex"
                          >
                            <GripVertical className="size-3.5" /> Drag
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {meta.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="inline-flex items-center rounded-md border border-border/70 bg-secondary/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        #{meta.category}
                      </span>

                      {isVisible ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                            <Check className="size-3.5" />
                            <span>Added</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onToggleWidget(meta.id, true)}
                            title={`Remove ${meta.title} from overview`}
                            aria-label={`Remove ${meta.title} from overview`}
                            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleWidget(meta.id, false)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
                        >
                          Select
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </SlideOverDrawer>
  );
}
