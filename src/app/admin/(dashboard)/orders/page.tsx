"use client";

import * as React from "react";
import Link from "next/link";
import { FileText, Printer, RotateCcw, Search, Sparkles, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FloatingBulkDock } from "@/components/admin/floating-bulk-dock";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  OrderStatusReceipt,
  SAMPLE_ORDER_RECEIPT_DATA,
} from "@/components/orders/OrderStatusReceipt";
import type { OrderStatusReceiptData } from "@/modules/orders/receipt-mapper";

interface OrderItem {
  id: string;
  productTitleSnapshot: string;
  variantLabelSnapshot: string;
  skuSnapshot: string;
  quantity: number;
  unitPrice: string;
}

interface Shipment {
  id: string;
  courierProvider: string;
  trackingCode: string;
  courierStatus: string;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  totalAmount: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  createdAt: string;
  items: OrderItem[];
  shipments: Shipment[];
}

type OrderTab =
  | "all"
  | "pending_delivery_fee"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "pending_restock_inspection"
  | "cancelled";

export default function AdminOrdersPage() {
  const [allOrders, setAllOrders] = React.useState<AdminOrder[]>([]);
  const [statusTab, setStatusTab] = React.useState<OrderTab>("all");
  const [search, setSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [courierProvider, setCourierProvider] = React.useState("steadfast");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Slide-over Order Status Receipt drawer (preserves receipt-04 UI!)
  const [drawerReceipt, setDrawerReceipt] =
    React.useState<OrderStatusReceiptData | null>(null);
  const [drawerLoading, setDrawerLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      setAllOrders(await adminFetch<AdminOrder[]>("/api/admin/orders"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filteredOrders = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((o) => {
      if (statusTab !== "all" && o.orderStatus !== statusTab) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [allOrders, statusTab, search]);

  const countByStatus = React.useCallback(
    (status: string) => allOrders.filter((o) => o.orderStatus === status).length,
    [allOrders]
  );

  async function openReceiptDrawer(orderId: string) {
    setDrawerLoading(true);
    setError(null);
    try {
      const receipt = await adminFetch<OrderStatusReceiptData>(
        `/api/admin/orders/${orderId}/receipt`
      );
      setDrawerReceipt(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load receipt");
    } finally {
      setDrawerLoading(false);
    }
  }

  async function bookCourier(orderIds: string[]) {
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ bookedCount: number }>(
        "/api/admin/orders/book-courier",
        {
          method: "POST",
          body: JSON.stringify({ orderIds, courierProvider }),
        }
      );
      setSelectedIds([]);
      setNotice(`Booked ${res.bookedCount} order(s) to ${courierProvider}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Courier booking failed");
    }
  }

  async function confirmFullRtoRestock(order: AdminOrder) {
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/restock`, {
        method: "POST",
        body: JSON.stringify({
          items: order.items.map((i) => ({
            orderItemId: i.id,
            restockQty: i.quantity,
          })),
          note: "Inspected and confirmed restock via admin board",
        }),
      });
      setNotice(`Confirmed RTO inspection & restocked ${order.orderNumber}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restock failed");
    }
  }

  const allVisibleSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((o) => selectedIds.includes(o.id));

  return (
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
            Orders &amp; 1-Click Dispatch
          </h1>
          <p className="text-[13.5px] text-muted-foreground">
            Inspect complete Order Status Receipts, book couriers in bulk, and confirm RTO restock inspections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setDrawerReceipt(SAMPLE_ORDER_RECEIPT_DATA)}
          >
            <Sparkles className="size-3.5" /> Preview Sample Receipt
          </Button>
          <Select
            className="w-36"
            value={courierProvider}
            onChange={(e) => setCourierProvider(e.target.value)}
          >
            <option value="steadfast">Steadfast</option>
            <option value="pathao">Pathao</option>
            <option value="redx">RedX</option>
            <option value="mock">Mock Courier</option>
          </Select>
        </div>
      </div>

      {/* Top Filter Bar: Segmented Status Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          layoutId="orders-status-tabs"
          value={statusTab}
          onChange={setStatusTab}
          items={[
            { value: "all", label: "All", count: allOrders.length },
            {
              value: "pending_delivery_fee",
              label: "Pending Fee",
              count: countByStatus("pending_delivery_fee"),
            },
            {
              value: "confirmed",
              label: "Confirmed",
              count: countByStatus("confirmed"),
            },
            {
              value: "shipped",
              label: "Shipped",
              count: countByStatus("shipped"),
            },
            {
              value: "delivered",
              label: "Delivered",
              count: countByStatus("delivered"),
            },
            {
              value: "pending_restock_inspection",
              label: "RTO Inspection",
              count: countByStatus("pending_restock_inspection"),
            },
            {
              value: "cancelled",
              label: "Cancelled",
              count: countByStatus("cancelled"),
            },
          ]}
        />

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filter order #, phone, name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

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

      {/* Crisp Interactive Data Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-secondary/60 text-[11.5px] font-medium uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked
                          ? filteredOrders.map((o) => o.id)
                          : []
                      )
                    }
                  />
                </th>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Courier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-foreground">
                      No orders match this view
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Orders submitted via /api/v1/checkout/submit appear here instantly.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-4"
                      onClick={() => setDrawerReceipt(SAMPLE_ORDER_RECEIPT_DATA)}
                    >
                      <Sparkles className="size-3.5" /> Open Sample Order Status Receipt
                    </Button>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const checked = selectedIds.includes(o.id);
                  const latestShipment = o.shipments[0];
                  return (
                    <tr
                      key={o.id}
                      className="h-[54px] transition-colors hover:bg-secondary/40"
                    >
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds(
                              e.target.checked
                                ? [...selectedIds, o.id]
                                : selectedIds.filter((id) => id !== o.id)
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => void openReceiptDrawer(o.id)}
                          className="font-mono font-semibold text-foreground hover:underline cursor-pointer"
                        >
                          {o.orderNumber}
                        </button>
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {new Date(o.createdAt).toLocaleDateString()} ·{" "}
                          {o.items.length} item(s)
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {o.customerName}
                          </span>
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {o.customerId ? "Member" : "Guest"}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {o.customerPhone}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-medium uppercase text-foreground">
                            {o.paymentMethod}
                          </span>
                          <StatusBadge status={o.paymentStatus} />
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                        ৳{o.totalAmount}
                      </td>
                      <td className="px-4 py-2.5">
                        {latestShipment ? (
                          <div className="space-y-0.5">
                            <span className="font-mono text-xs font-medium text-foreground">
                              {latestShipment.trackingCode}
                            </span>
                            <p className="text-[11px] uppercase text-muted-foreground">
                              {latestShipment.courierProvider}
                            </p>
                          </div>
                        ) : ["confirmed", "packed"].includes(o.orderStatus) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => void bookCourier([o.id])}
                          >
                            <Truck className="size-3" /> Book
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={o.orderStatus} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            disabled={drawerLoading}
                            onClick={() => void openReceiptDrawer(o.id)}
                          >
                            <FileText className="size-3" /> Receipt
                          </Button>

                          {o.orderStatus === "pending_restock_inspection" ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 text-xs"
                              onClick={() => void confirmFullRtoRestock(o)}
                            >
                              <RotateCcw className="size-3" /> Restock
                            </Button>
                          ) : null}

                          <Link
                            href={`/admin/print/${o.id}/memo`}
                            target="_blank"
                            title="Print Cash Memo"
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Printer className="size-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Glass Bulk Action Dock */}
      <FloatingBulkDock
        selectedCount={selectedIds.length}
        onClear={() => setSelectedIds([])}
      >
        <Button
          size="sm"
          className="rounded-full"
          onClick={() => void bookCourier(selectedIds)}
        >
          <Truck className="size-3.5" /> Book Courier ({selectedIds.length})
        </Button>
      </FloatingBulkDock>

      {/* Slide-Over Inspection Drawer preserving OrderStatusReceipt (receipt-04) */}
      <SlideOverDrawer
        open={Boolean(drawerReceipt)}
        onClose={() => setDrawerReceipt(null)}
        size="xl"
        title={drawerReceipt?.orderNumber ?? "Order Receipt"}
        subtitle={
          drawerReceipt
            ? `${drawerReceipt.customerName} · ${drawerReceipt.customerPhone}`
            : undefined
        }
        badge={
          drawerReceipt ? (
            <StatusBadge status={drawerReceipt.orderStatus} />
          ) : null
        }
      >
        {drawerReceipt ? (
          <OrderStatusReceipt data={drawerReceipt} mode="admin" compact />
        ) : null}
      </SlideOverDrawer>
    </div>
  );
}
