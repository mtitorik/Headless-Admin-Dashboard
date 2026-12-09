"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const SHORTCUTS = [
  { label: "New Order", href: "/admin/orders?new=1" },
  { label: "New Product", href: "/admin/catalog?tab=products&new=1" },
  { label: "Offers & Coupons", href: "/admin/offers" },
  { label: "Site Health", href: "/admin/health" },
  { label: "Store Settings", href: "/admin/settings" },
  { label: "Analytics", href: "/admin/analytics" },
];

export function QuickShortcutsBox() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-2xs">
      <h2 className="text-sm font-semibold text-foreground">Quick Shortcuts</h2>
      <div className="mt-3 grid grid-cols-1 gap-2 text-xs @xs:grid-cols-2 @md:grid-cols-3">
        {SHORTCUTS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex items-center justify-between rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <span>{link.label}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
