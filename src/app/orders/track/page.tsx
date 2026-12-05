"use client";

import * as React from "react";
import { Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  OrderStatusReceipt,
  SAMPLE_ORDER_RECEIPT_DATA,
} from "@/components/orders/OrderStatusReceipt";
import type { OrderStatusReceiptData } from "@/modules/orders/receipt-mapper";

export default function CustomerOrderTrackPage() {
  const [orderNumber, setOrderNumber] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [apiKey, setApiKey] = React.useState("pk_dev_headless_storefront_key");
  const [receipt, setReceipt] = React.useState<OrderStatusReceiptData | null>(
    null
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        order_number: orderNumber.trim(),
        phone: phone.trim(),
      });
      const res = await fetch(`/api/v1/orders/lookup?${qs.toString()}`, {
        headers: { "x-api-key": apiKey },
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: OrderStatusReceiptData;
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message ?? "Order not found");
      }
      setReceipt(json.data);
    } catch (err) {
      setReceipt(null);
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-background py-10">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 print:hidden">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-semibold text-foreground">
                Track Your Order &amp; Digital Receipt
              </h1>
              <p className="text-xs text-muted-foreground">
                Enter your order number and phone number to view live Order Journey milestones and receipt details.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setError(null);
                setReceipt({
                  ...SAMPLE_ORDER_RECEIPT_DATA,
                  items: SAMPLE_ORDER_RECEIPT_DATA.items.map(
                    ({ costPriceSnapshot: _stripped, ...rest }) => rest
                  ),
                });
              }}
            >
              <Sparkles className="size-3.5" /> Preview Sample Receipt
            </Button>
          </div>

          <form
            onSubmit={handleLookup}
            className="mt-4 grid gap-3 sm:grid-cols-3"
          >
            <Input
              required
              placeholder="Order # (e.g. ORD-261204-A9F2C1)"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
            <Input
              required
              placeholder="Phone (e.g. 01712345678)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Button type="submit" disabled={loading}>
              <Search className="size-4" />
              {loading ? "Looking up..." : "View Receipt"}
            </Button>
          </form>

          <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>Storefront API Key:</span>
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-60 rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-foreground"
            />
          </div>

          {error ? (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}
        </div>
      </div>

      {receipt ? (
        <OrderStatusReceipt data={receipt} mode="customer" />
      ) : null}
    </main>
  );
}
