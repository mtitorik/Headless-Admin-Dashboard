"use client";

import { PackageCheck } from "lucide-react";

export default function Logo({
  storeName = "Headless Commerce",
  subtitle,
}: {
  storeName?: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white">
        <PackageCheck className="size-4" />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold leading-tight tracking-tight text-foreground">
          {storeName}
        </span>
        {subtitle ? (
          <span className="text-[11px] leading-tight text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}
