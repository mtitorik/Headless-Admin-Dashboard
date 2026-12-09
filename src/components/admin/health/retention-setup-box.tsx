"use client";

import * as React from "react";
import { CheckCircle2, Copy, Trash2 } from "lucide-react";
import { BentoBox } from "@/components/admin/bento-grid";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export function RetentionSetupBox({
  storefrontUrl,
  onStorefrontUrlChange,
  retentionDays,
  onRetentionDaysChange,
  savingSettings,
  onSaveSettings,
  pruning,
  onPruneNow,
  storefrontSnippet,
  copiedSnippet,
  onCopySnippet,
}: {
  storefrontUrl: string;
  onStorefrontUrlChange: (v: string) => void;
  retentionDays: string;
  onRetentionDaysChange: (v: string) => void;
  savingSettings: boolean;
  onSaveSettings: (e: React.FormEvent) => void;
  pruning: boolean;
  onPruneNow: () => void;
  storefrontSnippet: string;
  copiedSnippet: boolean;
  onCopySnippet: () => void;
}) {
  return (
    <BentoBox
      colSpan={{ md: 6, xl: 7 }}
      title="Manual Retention & Storefront Telemetry Setup"
      bodyClassName="space-y-5"
    >
      <form onSubmit={onSaveSettings} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Storefront URL (for synthetic ping)
            </label>
            <Input
              type="url"
              placeholder="https://yourstore.com"
              value={storefrontUrl}
              onChange={(e) => onStorefrontUrlChange(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Performance Log Retention
            </label>
            <Select
              value={retentionDays}
              onChange={(e) => onRetentionDaysChange(e.target.value)}
            >
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days (Recommended)</option>
              <option value="90">90 days</option>
              <option value="0">Keep forever (manual cleanup only)</option>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={savingSettings}>
            {savingSettings ? "Saving..." : "Save Health Settings"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pruning}
            onClick={onPruneNow}
          >
            <Trash2 className="size-3.5" />
            {pruning ? "Cleaning..." : "Prune Old Logs Now"}
          </Button>
        </div>
      </form>

      <div className="border-t border-border pt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-foreground">
              External Storefront Tracking Snippet
            </p>
            <p className="text-[11px] text-muted-foreground">
              Admin Dashboard tracking is already built-in. Paste this into your customer storefront to track storefront visitors, load time, and crashes.
            </p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onCopySnippet}>
            {copiedSnippet ? (
              <CheckCircle2 className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
            Copy Snippet
          </Button>
        </div>
        <pre className="max-h-52 overflow-auto rounded-xl border border-border bg-secondary/50 p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {storefrontSnippet}
        </pre>
      </div>
    </BentoBox>
  );
}
