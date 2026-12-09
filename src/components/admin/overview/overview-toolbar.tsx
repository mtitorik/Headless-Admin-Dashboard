"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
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
  onOpenAddWidget,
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
  onOpenAddWidget: () => void;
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

        <div className="flex flex-wrap items-center justify-end gap-2">
          <AnimatePresence initial={false}>
            {customizing ? (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex shrink-0 items-center justify-end overflow-hidden"
              >
                <div className="flex w-max flex-nowrap items-center gap-2 whitespace-nowrap">
                  <div className="inline-flex h-8 items-center rounded-full border border-border bg-secondary p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onSetDensity("standard")}
                      className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition-colors ${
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
                      className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 font-medium transition-colors ${
                        layoutPref.density === "compact"
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Compact
                    </button>
                  </div>

                  <div className="hidden h-4 w-px bg-border sm:block" />

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onOpenAddWidget}
                    className="h-8 whitespace-nowrap rounded-full px-3 text-xs"
                  >
                    <Plus className="size-3.5" />
                    Add Widget
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onResetLayout}
                    className="h-8 whitespace-nowrap rounded-full px-3 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset Default
                  </Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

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
    </>
  );
}
