"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintToolbar({ label = "Print Document" }: { label?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 print:hidden">
      <span className="text-xs text-zinc-500">
        Print-ready layout (toolbar hides automatically when printing)
      </span>
      <Button size="sm" onClick={() => window.print()}>
        <Printer className="h-3.5 w-3.5" /> {label}
      </Button>
    </div>
  );
}
