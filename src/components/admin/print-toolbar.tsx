"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, PackageCheck, Printer, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PrintSizeOption {
  value: string;
  label: string;
}

export function PrintToolbar({
  label = "Print Document",
  orderId,
  activeDoc,
  sizeOptions,
  selectedSize,
  onSizeChange,
}: {
  label?: string;
  orderId?: string;
  activeDoc?: "memo" | "pos" | "packing-slip";
  sizeOptions?: PrintSizeOption[];
  selectedSize?: string;
  onSizeChange?: (value: string) => void;
}) {
  const docTabs = orderId
    ? [
        {
          key: "memo" as const,
          label: "Cash Memo",
          href: `/admin/print/${orderId}/memo`,
          icon: FileText,
        },
        {
          key: "pos" as const,
          label: "POS Thermal",
          href: `/admin/print/${orderId}/pos`,
          icon: Receipt,
        },
        {
          key: "packing-slip" as const,
          label: "Packing Slip",
          href: `/admin/print/${orderId}/packing-slip`,
          icon: PackageCheck,
        },
      ]
    : [];

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white/95 px-3.5 py-2.5 shadow-[0_8px_30px_rgb(0,0,0,0.06)] backdrop-blur-md print:hidden">
      {/* Left: Back + Document Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/admin/orders"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Orders</span>
        </Link>

        {docTabs.length > 0 ? (
          <div className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100/80 p-0.5">
            {docTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeDoc === tab.key;
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                    isActive
                      ? "bg-zinc-950 text-white shadow-xs"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </div>
        ) : (
          <span className="text-xs text-zinc-500">
            Print-ready layout (toolbar hides automatically when printing)
          </span>
        )}
      </div>

      {/* Right: Paper / Roll Size Toggle + Print CTA */}
      <div className="flex items-center gap-2">
        {sizeOptions && sizeOptions.length > 0 && onSizeChange ? (
          <div className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100/80 p-0.5">
            {sizeOptions.map((opt) => {
              const active = selectedSize === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSizeChange(opt.value)}
                  className={`cursor-pointer rounded-full px-2.5 py-1 font-mono text-[11px] font-medium transition-all ${
                    active
                      ? "bg-white text-zinc-950 shadow-2xs ring-1 ring-zinc-200"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <Button
          size="sm"
          onClick={() => window.print()}
          className="h-8 rounded-full bg-zinc-950 px-4 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" /> {label}
        </Button>
      </div>
    </div>
  );
}
