"use client";

import * as React from "react";
import { Eye } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { StatusBadge } from "@/components/admin/status-badge";

interface ReturnRequestRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  requestType: "return" | "exchange";
  initiatedBy: "customer" | "admin";
  status: "requested" | "approved" | "rejected" | "completed";
  reason: string;
  refundMethod: string | null;
  refundAmount: string | null;
  payoutReference: string | null;
  exchangeOrderId: string | null;
  items: Array<{
    id: string;
    orderItemId: string;
    productTitle?: string;
    variantLabel?: string | null;
    sku?: string | null;
    quantity: number;
    restockItem: boolean;
    exchangeVariantId: string | null;
  }>;
  proofs: Array<{ id: string; mediaType: string; mediaUrl: string }>;
}

type ReturnQueueTab = "all" | "requested" | "approved" | "exchanges" | "resolved";

export default function AdminReturnsPage() {
  const [requests, setRequests] = React.useState<ReturnRequestRow[]>([]);
  const [queueTab, setQueueTab] = React.useState<ReturnQueueTab>("all");
  const [activeReturn, setActiveReturn] = React.useState<ReturnRequestRow | null>(
    null
  );
  const [restockMap, setRestockMap] = React.useState<Record<string, boolean>>({});
  const [refundMethod, setRefundMethod] = React.useState<
    "store_credit" | "manual_payout"
  >("store_credit");
  const [refundAmount, setRefundAmount] = React.useState("");
  const [payoutRef, setPayoutRef] = React.useState("");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      setRequests(await adminFetch<ReturnRequestRow[]>("/api/admin/returns"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load returns");
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  function openReviewDrawer(row: ReturnRequestRow) {
    setActiveReturn(row);
    const map: Record<string, boolean> = {};
    for (const item of row.items) {
      map[item.id] = item.restockItem;
    }
    setRestockMap(map);
    setRefundMethod(
      row.refundMethod === "manual_payout" ? "manual_payout" : "store_credit"
    );
    setRefundAmount(row.refundAmount ?? "");
    setPayoutRef(row.payoutReference ?? "");
  }

  async function resolve(
    row: ReturnRequestRow,
    decision: "approved" | "rejected" | "completed"
  ) {
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/returns/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          decision,
          restockOverrides: row.items.map((item) => ({
            returnItemId: item.id,
            restockItem: Boolean(restockMap[item.id]),
          })),
          ...(decision !== "rejected" && Number(refundAmount) > 0
            ? {
                refundMethod,
                refundAmount: Number(refundAmount),
                payoutReference:
                  refundMethod === "manual_payout" ? payoutRef : null,
              }
            : {}),
        }),
      });
      setNotice(`Return request for ${row.orderNumber} marked ${decision}.`);
      setActiveReturn(null);
      setRefundAmount("");
      setPayoutRef("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolution failed");
    }
  }

  const filtered = React.useMemo(() => {
    return requests.filter((r) => {
      if (queueTab === "requested") return r.status === "requested";
      if (queueTab === "approved") return r.status === "approved";
      if (queueTab === "exchanges") return r.requestType === "exchange";
      if (queueTab === "resolved")
        return r.status === "completed" || r.status === "rejected";
      return true;
    });
  }, [requests, queueTab]);

  return (
    <div className="space-y-5">
      <SegmentedTabs
        layoutId="returns-queue-tabs"
        value={queueTab}
        onChange={setQueueTab}
        items={[
          { value: "all", label: "All", count: requests.length },
          {
            value: "requested",
            label: "Needs Review",
            count: requests.filter((r) => r.status === "requested").length,
          },
          {
            value: "approved",
            label: "Approved",
            count: requests.filter((r) => r.status === "approved").length,
          },
          {
            value: "exchanges",
            label: "Exchanges",
            count: requests.filter((r) => r.requestType === "exchange").length,
          },
          {
            value: "resolved",
            label: "Completed / Rejected",
            count: requests.filter(
              (r) => r.status === "completed" || r.status === "rejected"
            ).length,
          },
        ]}
      />

      {notice ? (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-secondary/60 text-[11.5px] font-medium uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Proofs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-xs text-muted-foreground"
                  >
                    No return or exchange requests in this queue.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="h-[52px] hover:bg-secondary/40">
                    <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                      {r.orderNumber}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">
                        {r.customerName}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {r.customerPhone}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge
                        status={r.requestType}
                        label={`${r.requestType} (${r.initiatedBy})`}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-xs tabular-nums text-muted-foreground">
                      {r.proofs.length} file(s)
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => openReviewDrawer(r)}
                      >
                        <Eye className="size-3.5" /> Review &amp; Resolve
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Split-Pane Return Proof Review Drawer */}
      <SlideOverDrawer
        open={Boolean(activeReturn)}
        onClose={() => setActiveReturn(null)}
        size="xl"
        title={
          activeReturn
            ? `${activeReturn.orderNumber} · ${activeReturn.requestType.toUpperCase()}`
            : "Return Review"
        }
        subtitle={
          activeReturn
            ? `${activeReturn.customerName} (${activeReturn.customerPhone})`
            : undefined
        }
        badge={activeReturn ? <StatusBadge status={activeReturn.status} /> : null}
      >
        {activeReturn ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Left Pane: Customer Proof Viewer */}
            <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Customer Reason &amp; Proof Media
                </h3>
                <p className="mt-2 rounded-xl bg-secondary/60 p-3 text-sm text-foreground">
                  {activeReturn.reason}
                </p>
              </div>

              {activeReturn.proofs.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No photo or video proofs attached.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeReturn.proofs.map((p) =>
                    p.mediaType === "video" ? (
                      <video
                        key={p.id}
                        src={p.mediaUrl}
                        controls
                        className="w-full rounded-xl border border-border bg-black"
                      />
                    ) : (
                      <a
                        key={p.id}
                        href={p.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden rounded-xl border border-border"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.mediaUrl}
                          alt="Return proof"
                          className="max-h-64 w-full object-cover transition hover:scale-[1.01]"
                        />
                      </a>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Right Pane: Restock Toggles & Manual Refund Controls */}
            <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Items &amp; Restock Inspection
                </h3>
                {activeReturn.items.map((item) => (
                  <label
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {item.productTitle ?? "Order Item"}
                        {item.variantLabel ? ` (${item.variantLabel})` : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.sku ? `${item.sku} · ` : ""}Qty{" "}
                        <strong className="tabular-nums text-foreground">
                          {item.quantity}
                        </strong>{" "}
                        · Restock to inventory
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={activeReturn.status !== "requested"}
                      checked={Boolean(restockMap[item.id])}
                      onChange={(e) =>
                        setRestockMap({
                          ...restockMap,
                          [item.id]: e.target.checked,
                        })
                      }
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Manual Refund Mode (Zero Auto-Payouts)
                </h3>
                <Select
                  disabled={activeReturn.status !== "requested"}
                  value={refundMethod}
                  onChange={(e) =>
                    setRefundMethod(
                      e.target.value as "store_credit" | "manual_payout"
                    )
                  }
                >
                  <option value="store_credit">
                    Store Credit (Phone Wallet)
                  </option>
                  <option value="manual_payout">
                    Manual Payout (bKash / Nagad / Bank Ref)
                  </option>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  disabled={activeReturn.status !== "requested"}
                  placeholder="Refund Amount (optional)"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                />
                {refundMethod === "manual_payout" ? (
                  <Input
                    disabled={activeReturn.status !== "requested"}
                    placeholder="Transfer Reference ID (e.g. bKash TrxID)"
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                  />
                ) : null}
              </div>

              {activeReturn.status === "requested" ? (
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    className="flex-1"
                    onClick={() => void resolve(activeReturn, "completed")}
                  >
                    Approve &amp; Complete
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void resolve(activeReturn, "rejected")}
                  >
                    Reject
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  This request has already been resolved ({activeReturn.status}).
                </p>
              )}
            </div>
          </div>
        ) : null}
      </SlideOverDrawer>
    </div>
  );
}
