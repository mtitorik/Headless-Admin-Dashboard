"use client";

import * as React from "react";
import {
  Check,
  LayoutGrid,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type {
  DashboardDensity,
  DashboardLayoutPreference,
  DashboardTrendDays,
} from "@/db/schema";
import { DASHBOARD_WIDGET_REGISTRY } from "@/lib/dashboard-layout";
import { AnimatedCollapse } from "@/components/admin/animated-collapse";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { Button } from "@/components/ui/button";

export function OverviewToolbar({
  lastUpdated,
  refreshing,
  onRefresh,
  days,
  onDaysChange,
  customizing,
  onToggleCustomizing,
  layoutPref,
  onSetDensity,
  onSetTrendDays,
  onToggleWidget,
  onResetLayout,
}: {
  lastUpdated: Date | null;
  refreshing: boolean;
  onRefresh: () => void;
  days: "1" | "7" | "30" | "90";
  onDaysChange: (d: "1" | "7" | "30" | "90") => void;
  customizing: boolean;
  onToggleCustomizing: () => void;
  layoutPref: DashboardLayoutPreference;
  onSetDensity: (d: DashboardDensity) => void;
  onSetTrendDays: (d: DashboardTrendDays) => void;
  onToggleWidget: (id: string, currentlyVisible: boolean) => void;
  onResetLayout: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span className="font-medium text-foreground">Live</span>
            {lastUpdated ? (
              <span className="tabular-nums text-muted-foreground">
                ·{" "}
                {lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh now"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={customizing ? "default" : "outline"}
            onClick={onToggleCustomizing}
            className="h-8 rounded-full px-3 text-xs"
          >
            <SlidersHorizontal className="size-3.5" />
            {customizing ? "Done" : "Customize"}
          </Button>
          <SegmentedTabs
            layoutId="command-center-range"
            value={days}
            onChange={onDaysChange}
            items={[
              { value: "1", label: "Today" },
              { value: "7", label: "7D" },
              { value: "30", label: "30D" },
              { value: "90", label: "90D" },
            ]}
          />
        </div>
      </div>

      <AnimatedCollapse open={customizing}>
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LayoutGrid className="size-4 text-foreground" />
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Customize Your Dashboard
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Drag widgets anywhere—even below another card—resize from edges or bottom-right corner, or add/hide widgets. Saved to your account across devices.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary p-0.5 text-[11px]">
                <span className="pl-2 pr-1 text-[10px] font-medium text-muted-foreground">
                  Trend:
                </span>
                {([7, 15, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onSetTrendDays(d)}
                    className={`cursor-pointer rounded-full px-2 py-1 font-medium tabular-nums transition-colors ${
                      (layoutPref.trendDays ?? 15) === d
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded-full border border-border bg-secondary p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onSetDensity("standard")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors ${
                    layoutPref.density === "standard"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => onSetDensity("compact")}
                  className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors ${
                    layoutPref.density === "compact"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Compact
                </button>
              </div>

              <div className="hidden h-5 w-px bg-border sm:block" />

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onResetLayout}
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
                Reset Default
              </Button>
            </div>
          </div>

          <div className="border-t border-border/70 pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Add / Manage Widgets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DASHBOARD_WIDGET_REGISTRY.map((meta) => {
                const cfg = layoutPref.widgets.find((w) => w.id === meta.id);
                const visible = cfg ? !cfg.hidden : !meta.defaultHidden;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => onToggleWidget(meta.id, visible)}
                    title={meta.description}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      visible
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {visible ? <Check className="size-3" /> : <Plus className="size-3" />}
                    {meta.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </AnimatedCollapse>
    </>
  );
}
