"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { CrashItem } from "./health-types";

export function CrashReportsBox({
  crashes,
  crashFilter,
  onFilterChange,
  onSelectCrash,
  onUpdateStatus,
  onSendTestCrash,
}: {
  crashes: CrashItem[];
  crashFilter: "all" | "open" | "resolved" | "ignored";
  onFilterChange: (next: "all" | "open" | "resolved" | "ignored") => void;
  onSelectCrash: (crash: CrashItem) => void;
  onUpdateStatus: (id: string, status: "open" | "resolved" | "ignored") => void;
  onSendTestCrash: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 12 }}
      title="Crash & Error Reports"
      icon={AlertTriangle}
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            layoutId="crash-status-filter"
            value={crashFilter}
            onChange={onFilterChange}
            items={[
              { value: "open", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "ignored", label: "Ignored" },
              { value: "all", label: "All" },
            ]}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onSendTestCrash}
          >
            Send Test Crash
          </Button>
        </div>
      }
    >
      {crashes.length === 0 ? (
        <div className="py-10 text-center">
          <CheckCircle2 className="mx-auto size-8 text-emerald-500" />
          <p className="mt-2 text-sm font-medium text-foreground">
            No {crashFilter === "all" ? "" : crashFilter} crash reports
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Client JS errors, unhandled rejections, and API 5xx failures appear here automatically.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-xl border border-border">
          {crashes.map((c) => (
            <div
              key={c.id}
              className="admin-row-hover flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <button
                type="button"
                onClick={() => onSelectCrash(c)}
                className="min-w-0 flex-1 cursor-pointer text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={
                      c.status === "open"
                        ? "danger"
                        : c.status === "resolved"
                          ? "success"
                          : "secondary"
                    }
                  >
                    {c.status}
                  </Badge>
                  <Badge variant="secondary">{c.surface}</Badge>
                  <Badge variant="secondary">{c.source}</Badge>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {c.path}
                  </span>
                </div>
                <p className="mt-1 truncate font-medium text-foreground">
                  {c.message}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {c.occurrenceCount}x · {c.browser ?? "Unknown"} / {c.os ?? "Unknown"} · Last seen{" "}
                  {new Date(c.lastSeenAt).toLocaleString()}
                </p>
              </button>

              <div className="flex items-center gap-1.5">
                {c.status !== "resolved" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onUpdateStatus(c.id, "resolved")}
                  >
                    Resolve
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onUpdateStatus(c.id, "open")}
                  >
                    Reopen
                  </Button>
                )}
                {c.status !== "ignored" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onUpdateStatus(c.id, "ignored")}
                  >
                    Ignore
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </BentoBox>
  );
}
