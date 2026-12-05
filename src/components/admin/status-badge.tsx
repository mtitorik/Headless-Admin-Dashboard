import * as React from "react";
import { cn } from "@/lib/utils";

export type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_MAP: Record<SemanticTone, { wrap: string; dot: string }> = {
  success: {
    wrap: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/25",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  warning: {
    wrap: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25",
    dot: "bg-amber-500 dark:bg-amber-400",
  },
  danger: {
    wrap: "bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/25",
    dot: "bg-rose-500 dark:bg-rose-400",
  },
  info: {
    wrap: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25",
    dot: "bg-sky-500 dark:bg-sky-400",
  },
  neutral: {
    wrap: "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10",
    dot: "bg-slate-400 dark:bg-zinc-400",
  },
};

export function inferStatusTone(status: string): SemanticTone {
  const s = status.toLowerCase();
  if (
    [
      "delivered",
      "paid",
      "in_stock",
      "approved",
      "converted",
      "completed",
      "published",
      "active",
      "registered",
    ].includes(s)
  ) {
    return "success";
  }
  if (
    [
      "pending_delivery_fee",
      "pending_restock_inspection",
      "low_stock",
      "requested",
      "pending",
      "watch",
      "partially_refunded",
    ].includes(s)
  ) {
    return "warning";
  }
  if (
    [
      "returned",
      "rto",
      "out_of_stock",
      "cancelled",
      "refunded",
      "blocked",
      "rejected",
      "expired",
    ].includes(s)
  ) {
    return "danger";
  }
  if (
    [
      "confirmed",
      "packed",
      "shipped",
      "exchanged",
      "exchange",
      "preorder",
      "in_transit",
    ].includes(s)
  ) {
    return "info";
  }
  return "neutral";
}

export function StatusBadge({
  status,
  label,
  tone,
  className,
}: {
  status: string;
  label?: string;
  tone?: SemanticTone;
  className?: string;
}) {
  const resolved = tone ?? inferStatusTone(status);
  const styles = TONE_MAP[resolved];
  const display =
    label ??
    status
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap",
        styles.wrap,
        className
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", styles.dot)} />
      {display}
    </span>
  );
}
