"use client";

import * as React from "react";
import { EyeOff, GripVertical } from "lucide-react";
import type { DashboardDensity } from "@/db/schema";
import { cn } from "@/lib/utils";

export function DashboardWidgetShell({
  title,
  density,
  customizing,
  onHide,
  children,
}: {
  title: string;
  density: DashboardDensity;
  customizing: boolean;
  onHide: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "group relative flex h-full w-full flex-col rounded-2xl transition-shadow duration-150",
        customizing &&
          "cursor-grab ring-1 ring-dashed ring-border hover:ring-foreground/30 active:cursor-grabbing",
        density === "compact" && "[&_.widget-body>*]:p-3.5"
      )}
    >
      {/* Floating Zero-Height Customize Controls (Top-Center Overlay) */}
      {customizing ? (
        <div
          className="widget-no-drag absolute top-1.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-card/95 p-0.5 shadow-sm backdrop-blur-sm"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <span
            title={`Drag anywhere on ${title} to move`}
            className="inline-flex size-6 items-center justify-center text-muted-foreground"
          >
            <GripVertical className="size-3" />
          </span>
          <button
            type="button"
            onClick={onHide}
            title="Hide widget"
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-500"
          >
            <EyeOff className="size-3" />
          </button>
        </div>
      ) : null}

      <div className="widget-body admin-widget-container flex min-h-0 flex-1 flex-col overflow-auto [&>*]:h-full [&>*]:min-h-0">
        {children}
      </div>
    </div>
  );
}
