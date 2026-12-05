"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Truck,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FloatingBulkDock } from "@/components/admin/floating-bulk-dock";
import {
  CreateOrderDrawer,
  type CreatedManualOrder,
} from "@/components/admin/create-order-drawer";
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

const PAGE_SIZE = 20;

const VALID_ORDER_TABS: OrderTab[] = [
  "all",
  "pending_delivery_fee",
  "confirmed",
  "shipped",
  "delivered",
  "pending_restock_inspection",
  "cancelled",
];

export default function AdminOrdersPage() {
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const urlStatus = searchParams.get("status");

  const [allOrders, setAllOrders] = React.useState<AdminOrder[]>([]);
  const [statusTab, setStatusTab] = React.useState<OrderTab>(
    urlStatus && VALID_ORDER_TABS.includes(urlStatus as OrderTab)
      ? (urlStatus as OrderTab)
      : "all"
  );
  const [search, setSearch] = React.useState(urlQ);

  React.useEffect(() => {
    if (urlQ) setSearch(urlQ);
  }, [urlQ]);

  React.useEffect(() => {
    if (urlStatus && VALID_ORDER_TABS.includes(urlStatus as OrderTab)) {
      setStatusTab(urlStatus as OrderTab);
    }
  }, [urlStatus]);
  const [page, setPage] = React.useState(1);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [courierProvider, setCourierProvider] = React.useState("steadfast");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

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

  React.useEffect(() => {
    setPage(1);
  }, [statusTab, search]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const paginatedOrders = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, currentPage]);

  const pageNumbers = React.useMemo(() => {
    const pages: Array<number | "ellipsis"> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (currentPage > 3) pages.push("ellipsis");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (currentPage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [currentPage, totalPages]);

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
    paginatedOrders.length > 0 &&
    paginatedOrders.every((o) => selectedIds.includes(o.id));

  return (
    <div className="space-y-5 pb-20">
      {/* Top Filter & Actions Bar */}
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Filter order #, phone, name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            className="w-32"
            value={courierProvider}
            onChange={(e) => setCourierProvider(e.target.value)}
          >
            <option value="steadfast">Steadfast</option>
            <option value="pathao">Pathao</option>
            <option value="redx">RedX</option>
            <option value="mock">Mock Courier</option>
          </Select>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-3.5" /> Create Order
          </Button>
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
                    onChange={(e) => {
                      const pageIds = paginatedOrders.map((o) => o.id);
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? Array.from(new Set([...prev, ...pageIds]))
                          : prev.filter((id) => !pageIds.includes(id))
                      );
                    }}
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
                paginatedOrders.map((o) => {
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

        {/* Pagination Footer (20 items per page) */}
        {filteredOrders.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-secondary/25 px-4 py-3 text-xs">
            <p className="tabular-nums text-muted-foreground">
              Showing{" "}
              <span className="font-medium text-foreground">
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredOrders.length)}
              </span>{" "}
              of{" "}
              <span className="font-medium text-foreground">
                {filteredOrders.length}
              </span>{" "}
              orders
            </p>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </Button>

              {pageNumbers.map((item, idx) =>
                item === "ellipsis" ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1.5 text-muted-foreground"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    className={`h-7 min-w-7 cursor-pointer rounded-lg px-2 font-mono text-xs tabular-nums transition-colors ${
                      item === currentPage
                        ? "bg-primary font-semibold text-primary-foreground"
                        : "border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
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

      {/* Create Manual Order Slide-Over Drawer */}
      <CreateOrderDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created: CreatedManualOrder) => {
          setNotice(
            `Created order ${created.orderNumber} (৳${created.totalAmount}).`
          );
          setPage(1);
          void load();
        }}
      />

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
