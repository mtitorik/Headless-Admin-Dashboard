"use client";

import * as React from "react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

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
  proofs: Array<{ id: string; mediaType: string; mediaUrl: string }>;
}

export default function AdminReturnsPage() {
  const [requests, setRequests] = React.useState<ReturnRequestRow[]>([]);
  const [refundMethod, setRefundMethod] = React.useState<"store_credit" | "manual_payout">("store_credit");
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

  async function resolve(
    id: string,
    decision: "approved" | "rejected" | "completed"
  ) {
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/returns/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          decision,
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
      setNotice(`Return request ${decision}.`);
      setRefundAmount("");
      setPayoutRef("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolution failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Returns, Exchanges &amp; Manual Refunds
        </h1>
        <p className="text-sm text-zinc-500">
          Review WebP/video return proofs, approve linked exchange orders, and issue manual Store Credit or Manual Payout refunds (zero auto-payouts).
        </p>
      </div>

      {notice ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Manual Refund Controls (Applied on Approve/Complete)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Select
            value={refundMethod}
            onChange={(e) =>
              setRefundMethod(
                e.target.value as "store_credit" | "manual_payout"
              )
            }
          >
            <option value="store_credit">Store Credit (Phone Wallet)</option>
            <option value="manual_payout">Manual Payout (bKash/Nagad/Bank)</option>
          </Select>
          <Input
            type="number"
            step="0.01"
            placeholder="Refund Amount (optional)"
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
          />
          <Input
            placeholder="Payout Txn Ref (required for manual payout)"
            value={payoutRef}
            onChange={(e) => setPayoutRef(e.target.value)}
            disabled={refundMethod !== "manual_payout"}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Return &amp; Exchange Requests ({requests.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {requests.length === 0 ? (
            <p className="text-xs text-zinc-500">No return or exchange requests yet.</p>
          ) : (
            requests.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-zinc-200 p-3 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-zinc-950">
                      {r.orderNumber}
                    </span>
                    <Badge variant="secondary">{r.requestType}</Badge>
                    <Badge variant="secondary">by {r.initiatedBy}</Badge>
                    <Badge
                      variant={
                        r.status === "completed" || r.status === "approved"
                          ? "success"
                          : r.status === "rejected"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>

                  {r.status === "requested" ? (
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        onClick={() => void resolve(r.id, "completed")}
                      >
                        Approve &amp; Complete
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void resolve(r.id, "rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </div>

                <p className="text-zinc-700">
                  <strong>
                    {r.customerName} ({r.customerPhone}):
                  </strong>{" "}
                  {r.reason}
                </p>

                {r.proofs.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {r.proofs.map((p) => (
                      <a
                        key={p.id}
                        href={p.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 underline"
                      >
                        View {p.mediaType} proof
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
