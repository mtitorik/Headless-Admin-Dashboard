"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { BentoBox, BentoGrid } from "@/components/admin/bento-grid";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface AdSpendLogItem {
  id: string;
  spendDate: string;
  channel: string;
  campaignName: string | null;
  amount: string;
}

export function AdSpendSection({
  spendForm,
  onSpendFormChange,
  onAddSpend,
  adLogs,
  adSpendRange,
  onRangeChange,
  onDeleteLog,
}: {
  spendForm: {
    spendDate: string;
    channel: string;
    campaignName: string;
    amount: string;
    notes: string;
  };
  onSpendFormChange: (next: {
    spendDate: string;
    channel: string;
    campaignName: string;
    amount: string;
    notes: string;
  }) => void;
  onAddSpend: (e: React.FormEvent) => void;
  adLogs: AdSpendLogItem[];
  adSpendRange: "7" | "30" | "90" | "all";
  onRangeChange: (next: "7" | "30" | "90" | "all") => void;
  onDeleteLog: (id: string) => Promise<void>;
}) {
  return (
    <BentoGrid>
      <BentoBox colSpan={{ md: 2, xl: 4 }} title="Log Daily Ad Spend">
        <form onSubmit={onAddSpend} className="space-y-3">
          <div>
            <label
              htmlFor="ad-spend-date"
              className="mb-1 block text-[11px] font-medium text-muted-foreground"
            >
              Spend Date *
            </label>
            <Input
              id="ad-spend-date"
              name="spendDate"
              type="date"
              required
              value={spendForm.spendDate}
              onChange={(e) =>
                onSpendFormChange({ ...spendForm, spendDate: e.target.value })
              }
            />
          </div>
          <div>
            <label
              htmlFor="ad-spend-channel"
              className="mb-1 block text-[11px] font-medium text-muted-foreground"
            >
              Channel / UTM Source *
            </label>
            <Input
              id="ad-spend-channel"
              name="channel"
              required
              placeholder="e.g. facebook, google, tiktok"
              value={spendForm.channel}
              onChange={(e) =>
                onSpendFormChange({ ...spendForm, channel: e.target.value })
              }
            />
          </div>
          <div>
            <label
              htmlFor="ad-spend-campaign"
              className="mb-1 block text-[11px] font-medium text-muted-foreground"
            >
              Campaign Name (Optional)
            </label>
            <Input
              id="ad-spend-campaign"
              name="campaignName"
              placeholder="e.g. Eid Flash Sale"
              value={spendForm.campaignName}
              onChange={(e) =>
                onSpendFormChange({ ...spendForm, campaignName: e.target.value })
              }
            />
          </div>
          <div>
            <label
              htmlFor="ad-spend-amount"
              className="mb-1 block text-[11px] font-medium text-muted-foreground"
            >
              Amount (৳) *
            </label>
            <Input
              id="ad-spend-amount"
              name="amount"
              required
              type="number"
              step="0.01"
              placeholder="0.00"
              value={spendForm.amount}
              onChange={(e) =>
                onSpendFormChange({ ...spendForm, amount: e.target.value })
              }
            />
          </div>
          <div className="pt-1">
            <Button type="submit" className="w-full">
              <Plus className="h-4 w-4" /> Log Ad Spend
            </Button>
          </div>
        </form>
      </BentoBox>

      <BentoBox
        colSpan={{ md: 4, xl: 8 }}
        title={`Recent Ad Spend Logs (${adLogs.length})`}
        subtitle={`Total in view: ৳${adLogs
          .reduce((sum, l) => sum + Number.parseFloat(l.amount || "0"), 0)
          .toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
        headerAction={
          <SegmentedTabs
            layoutId="ad-spend-range"
            value={adSpendRange}
            onChange={onRangeChange}
            items={[
              { value: "7", label: "7D" },
              { value: "30", label: "30D" },
              { value: "90", label: "90D" },
              { value: "all", label: "View All" },
            ]}
          />
        }
        bodyClassName="max-h-[340px] space-y-2 overflow-y-auto text-xs"
      >
        {adLogs.length === 0 ? (
          <p className="text-muted-foreground">No ad spend entries yet.</p>
        ) : (
          adLogs.map((log) => (
            <div
              key={log.id}
              className="admin-row-hover flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-muted-foreground">
                  {log.spendDate}
                </span>
                <Badge variant="secondary">{log.channel}</Badge>
                {log.campaignName ? (
                  <span className="text-foreground">{log.campaignName}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-foreground">
                  ৳{log.amount}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => void onDeleteLog(log.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          ))
        )}
      </BentoBox>
    </BentoGrid>
  );
}
