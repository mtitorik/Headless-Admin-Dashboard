"use client";

import * as React from "react";
import { EyeOff, GripVertical } from "lucide-react";
import type { DashboardDensity } from "@/db/schema";
import { cn } from "@/lib/utils";

export function DashboardWidgetShell({
  title,
  density,
  customizing,
  scrollable = true,
  onHide,
  children,
}: {
  title: string;
  density: DashboardDensity;
  customizing: boolean;
  scrollable?: boolean;
  onHide: () => void;
  children: React.ReactNode;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const scrollTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = React.useRef<{
    startY: number;
    startScrollTop: number;
    maxScrollTop: number;
    maxThumbTop: number;
  } | null>(null);

  const [isHovered, setIsHovered] = React.useState(false);
  const [isScrolling, setIsScrolling] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [thumb, setThumb] = React.useState({
    hasOverflow: false,
    height: 0,
    top: 0,
  });

  const updateThumb = React.useCallback(() => {
    if (!scrollable) return;
    const el = scrollRef.current;
    if (!el) return;

    const { scrollHeight, clientHeight, scrollTop } = el;
    const maxScrollTop = scrollHeight - clientHeight;

    if (maxScrollTop <= 1) {
      setThumb((prev) =>
        prev.hasOverflow ? { hasOverflow: false, height: 0, top: 0 } : prev
      );
      return;
    }

    const trackHeight = trackRef.current?.clientHeight ?? Math.max(0, clientHeight - 20);
    if (trackHeight <= 0) return;

    const height = Math.min(
      trackHeight,
      Math.max(24, Math.round((clientHeight / scrollHeight) * trackHeight))
    );
    const maxThumbTop = Math.max(0, trackHeight - height);
    const top = maxScrollTop > 0 ? (scrollTop / maxScrollTop) * maxThumbTop : 0;

    setThumb((prev) =>
      prev.hasOverflow &&
      Math.abs(prev.height - height) < 0.5 &&
      Math.abs(prev.top - top) < 0.5
        ? prev
        : { hasOverflow: true, height, top }
    );
  }, []);

  React.useEffect(() => {
    if (!scrollable) return;
    const el = scrollRef.current;
    if (!el) return;

    updateThumb();

    const ro = new ResizeObserver(() => {
      updateThumb();
    });
    ro.observe(el);
    for (const child of Array.from(el.children)) {
      ro.observe(child);
    }

    return () => {
      ro.disconnect();
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [scrollable, updateThumb, children]);

  const handleScroll = React.useCallback(() => {
    updateThumb();
    setIsScrolling(true);
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 900);
  }, [updateThumb]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.target !== trackRef.current) return;
    const el = scrollRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const rect = track.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const maxScrollTop = el.scrollHeight - el.clientHeight;
    const ratio = Math.min(1, Math.max(0, (clickY - thumb.height / 2) / Math.max(1, rect.height - thumb.height)));
    el.scrollTo({ top: ratio * maxScrollTop, behavior: "smooth" });
  };

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const el = scrollRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const maxScrollTop = el.scrollHeight - el.clientHeight;
    const maxThumbTop = Math.max(1, track.clientHeight - thumb.height);
    dragStateRef.current = {
      startY: e.clientY,
      startScrollTop: el.scrollTop,
      maxScrollTop,
      maxThumbTop,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const el = scrollRef.current;
    if (!drag || !el) return;
    const deltaY = e.clientY - drag.startY;
    el.scrollTop = drag.startScrollTop + (deltaY / drag.maxThumbTop) * drag.maxScrollTop;
  };

  const handleThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const showScrollbar =
    scrollable && thumb.hasOverflow && (isHovered || isScrolling || isDragging);

  return (
    <div
      onMouseEnter={() => {
        setIsHovered(true);
        updateThumb();
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xs transition-shadow duration-150 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]",
        customizing &&
          "cursor-grab border-dashed hover:border-foreground/35 active:cursor-grabbing",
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

      <div
        ref={scrollRef}
        data-scrollable={scrollable ? "true" : "false"}
        onScroll={scrollable ? handleScroll : undefined}
        className={cn(
          "widget-body admin-widget-container flex min-h-0 flex-1 flex-col [&>*]:flex-1 [&>*]:border-0 [&>*]:bg-transparent [&>*]:shadow-none [&>*]:ring-0",
          scrollable ? "[&>*]:min-h-fit" : "[&>*]:h-full [&>*]:min-h-0"
        )}
      >
        {children}
      </div>

      {/* Overlay scrollbar (zero layout width, auto-hides when idle) */}
      {scrollable ? (
        <div
          ref={trackRef}
          aria-hidden="true"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={handleTrackPointerDown}
          className={cn(
            "widget-no-drag absolute top-2.5 right-1 bottom-2.5 z-20 w-2 select-none transition-opacity duration-200 ease-out",
            showScrollbar
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          )}
        >
          <div
            onPointerDown={handleThumbPointerDown}
            onPointerMove={handleThumbPointerMove}
            onPointerUp={handleThumbPointerUp}
            onPointerCancel={handleThumbPointerUp}
            style={{
              height: `${thumb.height}px`,
              transform: `translateY(${thumb.top}px)`,
            }}
            className={cn(
              "mx-auto w-1 rounded-full transition-colors duration-150",
              isDragging
                ? "bg-foreground/55"
                : "bg-foreground/30 hover:bg-foreground/50"
            )}
          />
        </div>
      ) : null}
    </div>
  );
}
