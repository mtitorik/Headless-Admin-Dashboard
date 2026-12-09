"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  Download,
  FileText,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  StickyNote,
  Truck,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import {
  CreateOrderDrawer,
  type CreatedManualOrder,
  type DuplicateOrderPrefill,
} from "@/components/admin/create-order-drawer";
import { SegmentedTabs } from "@/components/admin/segmented-tabs";
import { SlideOverDrawer } from "@/components/admin/slide-over-drawer";
import { StatusBadge } from "@/components/admin/status-badge";
import { useToast } from "@/components/admin/toast";
import { OrderStatusReceipt } from "@/components/orders/OrderStatusReceipt";
import type { OrderStatusReceiptData } from "@/modules/orders/receipt-mapper";

interface OrderItem {
  id: string;
  variantId: string;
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
  shippingAddressJson?: { addressLine?: string };
  totalAmount: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  couponCode?: string | null;
  internalNotes?: string | null;
  customerOrderCount?: number;
  customerRtoCount?: number;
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

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

const COURIER_PROVIDERS = [
  { value: "steadfast", label: "Steadfast" },
  { value: "pathao", label: "Pathao" },
  { value: "redx", label: "RedX" },
  { value: "mock", label: "Mock Courier" },
] as const;

function BookViaDropdown({
  label = "Book via",
  variant = "outline",
  direction = "down",
  buttonClassName,
  onSelect,
}: {
  label?: string;
  variant?: "default" | "outline";
  direction?: "down" | "up";
  buttonClassName?: string;
  onSelect: (provider: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-block">
      <Button
        type="button"
        size="sm"
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        className={buttonClassName}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Truck className="size-3" />
        <span>{label}</span>
        <ChevronDown className="size-3 opacity-70" />
      </Button>
      {open ? (
        <div
          role="menu"
          className={`absolute right-0 z-40 min-w-[150px] overflow-hidden rounded-xl border border-border bg-card p-1 shadow-lg ${
            direction === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          {COURIER_PROVIDERS.map((p) => (
            <button
              key={p.value}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSelect(p.value);
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function AdminOrdersPage() {
  const searchParams = useSearchParams();
  const toast = useToast();
  const urlQ = searchParams.get("q") ?? "";
  const urlStatus = searchParams.get("status");
  const urlNew = searchParams.get("new") === "1";

  const [allOrders, setAllOrders] = React.useState<AdminOrder[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusTab, setStatusTab] = React.useState<OrderTab>(
    urlStatus && VALID_ORDER_TABS.includes(urlStatus as OrderTab)
      ? (urlStatus as OrderTab)
      : "all"
  );
  const [search, setSearch] = React.useState(urlQ);
  const [paymentFilter, setPaymentFilter] = React.useState("all");
  const [courierFilter, setCourierFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(urlNew);
  const [duplicatePrefill, setDuplicatePrefill] =
    React.useState<DuplicateOrderPrefill | null>(null);

  // Compact row print popover & internal note editor
  const [printMenuOrderId, setPrintMenuOrderId] = React.useState<string | null>(
    null
  );
  const [noteOrder, setNoteOrder] = React.useState<AdminOrder | null>(null);
  const [noteText, setNoteText] = React.useState("");

  // Slide-over Order Status Receipt drawer (preserves receipt-04 UI!)
  const [drawerReceipt, setDrawerReceipt] =
    React.useState<OrderStatusReceiptData | null>(null);
  const [drawerLoading, setDrawerLoading] = React.useState(false);

  React.useEffect(() => {
    if (urlQ) setSearch(urlQ);
  }, [urlQ]);
  React.useEffect(() => {
    if (urlStatus && VALID_ORDER_TABS.includes(urlStatus as OrderTab)) {
      setStatusTab(urlStatus as OrderTab);
    }
  }, [urlStatus]);
  React.useEffect(() => {
    if (urlNew) setCreateOpen(true);
  }, [urlNew]);

  const load = React.useCallback(async () => {
    try {
      setAllOrders(await adminFetch<AdminOrder[]>("/api/admin/orders"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const dispatchSummary = React.useMemo(() => {
    let toDispatch = 0;
    let inTransit = 0;
    let codToCollect = 0;
    for (const o of allOrders) {
      if (["pending", "confirmed", "packed"].includes(o.orderStatus)) {
        toDispatch++;
      }
      if (o.orderStatus === "shipped") {
        inTransit++;
      }
      if (
        o.paymentMethod !== "online" &&
        o.paymentStatus !== "paid" &&
        !["cancelled", "returned", "pending_restock_inspection"].includes(
          o.orderStatus
        )
      ) {
        codToCollect += Number.parseFloat(o.totalAmount) || 0;
      }
    }
    return { toDispatch, inTransit, codToCollect };
  }, [allOrders]);

  const filteredOrders = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((o) => {
      if (statusTab !== "all" && o.orderStatus !== statusTab) return false;
      if (paymentFilter !== "all" && o.paymentStatus !== paymentFilter)
        return false;
      if (courierFilter !== "all") {
        const prov = o.shipments[0]?.courierProvider ?? "none";
        if (prov !== courierFilter) return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.shipments[0]?.trackingCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [allOrders, statusTab, search, paymentFilter, courierFilter]);

  React.useEffect(() => {
    setPage(1);
  }, [statusTab, search, paymentFilter, courierFilter]);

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

  function copyText(text: string, label: string, key?: string) {
    void navigator.clipboard?.writeText(text);
    if (key) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    }
    toast.info(`Copied ${label}: ${text}`);
  }

  function exportFilteredCsv() {
    const headers = [
      "Order #",
      "Date",
      "Customer",
      "Phone",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Total",
      "Courier",
      "Tracking",
      "Internal Note",
    ];
    const csvRows = [
      headers.join(","),
      ...filteredOrders.map((o) =>
        [
          o.orderNumber,
          new Date(o.createdAt).toISOString().slice(0, 10),
          `"${o.customerName.replace(/"/g, '""')}"`,
          o.customerPhone,
          o.paymentMethod,
          o.paymentStatus,
          o.orderStatus,
          o.totalAmount,
          o.shipments[0]?.courierProvider ?? "",
          o.shipments[0]?.trackingCode ?? "",
          `"${(o.internalNotes ?? "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orders-${statusTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredOrders.length} orders to CSV.`);
  }

  async function openReceiptDrawer(orderId: string) {
    setDrawerLoading(true);
    try {
      const receipt = await adminFetch<OrderStatusReceiptData>(
        `/api/admin/orders/${orderId}/receipt`
      );
      setDrawerReceipt(receipt);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load receipt");
    } finally {
      setDrawerLoading(false);
    }
  }

  async function updateOrderStatus(orderId: string, nextStatus: string) {
    try {
      await adminFetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify({ orderStatus: nextStatus }),
      });
      toast.success(`Order marked ${nextStatus}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status update failed");
    }
  }

  async function markOrderPaid(orderId: string) {
    try {
      await adminFetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify({ paymentStatus: "paid" }),
      });
      toast.success("Payment marked as paid.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment update failed");
    }
  }

  async function saveInternalNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteOrder) return;
    try {
      await adminFetch(`/api/admin/orders/${noteOrder.id}`, {
        method: "PATCH",
        body: JSON.stringify({ internalNotes: noteText }),
      });
      toast.success(`Saved staff note for ${noteOrder.orderNumber}.`);
      setNoteOrder(null);
      setNoteText("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save note");
    }
  }

  async function bookCourier(orderIds: string[], provider: string) {
    try {
      const res = await adminFetch<{ bookedCount: number }>(
        "/api/admin/orders/book-courier",
        {
          method: "POST",
          body: JSON.stringify({ orderIds, courierProvider: provider }),
        }
      );
      toast.success(`Booked ${res.bookedCount} order(s) to ${provider}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Courier booking failed");
    }
  }

  async function confirmFullRtoRestock(order: AdminOrder) {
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
      toast.success(`Confirmed RTO inspection & restocked ${order.orderNumber}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restock failed");
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Daily Dispatch Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              To Dispatch
            </p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
              {loading ? "—" : dispatchSummary.toDispatch}
            </p>
          </div>
          <span className="rounded-lg bg-secondary p-2 text-muted-foreground">
            <Package className="size-4" />
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              In Transit
            </p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
              {loading ? "—" : dispatchSummary.inTransit}
            </p>
          </div>
          <span className="rounded-lg bg-secondary p-2 text-muted-foreground">
            <Truck className="size-4" />
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              COD To Collect
            </p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
              {loading
                ? "—"
                : `৳${dispatchSummary.codToCollect.toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}`}
            </p>
          </div>
          <span className="rounded-lg bg-emerald-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Active COD
          </span>
        </div>
      </div>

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
              label: "RTO",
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
          <Button
            size="sm"
            variant="outline"
            onClick={exportFilteredCsv}
            disabled={filteredOrders.length === 0}
          >
            <Download className="size-3.5" /> Export CSV
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setDuplicatePrefill(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="size-3.5" /> Create Order
          </Button>
        </div>
      </div>

      {/* Secondary Search + Payment & Courier Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filter by order #, phone, customer name, or tracking code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="w-36"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
        >
          <option value="all">All Payments</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="pending_delivery_fee">Pending Fee</option>
        </Select>
        <Select
          className="w-36"
          value={courierFilter}
          onChange={(e) => setCourierFilter(e.target.value)}
        >
          <option value="all">All Couriers</option>
          <option value="steadfast">Steadfast</option>
          <option value="pathao">Pathao</option>
          <option value="redx">RedX</option>
          <option value="none">Unbooked</option>
        </Select>
      </div>

      {/* Crisp Interactive Data Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_1px_2px_rgba(0,0,0,0.35)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-secondary/60 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="whitespace-nowrap px-3.5 py-3">Order #</th>
                <th className="px-3.5 py-3">Customer</th>
                <th className="whitespace-nowrap px-3.5 py-3">Payment</th>
                <th className="whitespace-nowrap px-3.5 py-3 text-right">Total</th>
                <th className="whitespace-nowrap px-3.5 py-3">Courier</th>
                <th className="whitespace-nowrap px-3.5 py-3">Status</th>
                <th className="whitespace-nowrap px-3.5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                [1, 2, 3, 4, 5].map((n) => (
                  <tr key={n}>
                    <td colSpan={7} className="px-4 py-3">
                      <div className="h-8 animate-pulse rounded-lg bg-secondary/50" />
                    </td>
                  </tr>
                ))
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-foreground">
                      No orders match this view
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try clearing filters or click Create Order to add a manual order.
                    </p>
                    {(statusTab !== "all" ||
                      search.trim() !== "" ||
                      paymentFilter !== "all" ||
                      courierFilter !== "all") ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => {
                          setStatusTab("all");
                          setSearch("");
                          setPaymentFilter("all");
                          setCourierFilter("all");
                          setPage(1);
                        }}
                      >
                        Clear filters
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((o) => {
                  const latestShipment = o.shipments[0];
                  const isRepeat = (o.customerOrderCount ?? 1) > 1;
                  const hasRtoRisk = (o.customerRtoCount ?? 0) > 0;

                  return (
                    <tr
                      key={o.id}
                      className="admin-row-hover"
                    >
                      <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openReceiptDrawer(o.id)}
                            className="cursor-pointer whitespace-nowrap font-mono font-semibold text-foreground hover:underline"
                          >
                            {o.orderNumber}
                          </button>
                          <button
                            type="button"
                            title="Copy order number"
                            onClick={() =>
                              copyText(o.orderNumber, "Order #", `order-${o.id}`)
                            }
                            className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                          >
                            {copiedKey === `order-${o.id}` ? (
                              <CheckCircle2 className="size-3 text-emerald-500" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                          </button>
                        </div>
                        <p
                          title={new Date(o.createdAt).toLocaleString()}
                          className="mt-0.5 text-[11px] tabular-nums text-muted-foreground"
                        >
                          {formatRelativeTime(o.createdAt)} · {o.items.length}{" "}
                          item(s)
                          {o.couponCode ? ` · ${o.couponCode}` : ""}
                        </p>
                      </td>
                      <td className="min-w-[170px] px-3.5 py-3 align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {o.customerName}
                          </span>
                          {isRepeat ? (
                            <span className="rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              Repeat ({o.customerOrderCount})
                            </span>
                          ) : null}
                          {hasRtoRisk ? (
                            <span className="rounded-full bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300">
                              RTO Risk
                            </span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          title="Click to copy phone"
                          onClick={() =>
                            copyText(o.customerPhone, "Phone", `phone-${o.id}`)
                          }
                          className="mt-0.5 inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <span>{o.customerPhone}</span>
                          {copiedKey === `phone-${o.id}` ? (
                            <CheckCircle2 className="size-3 text-emerald-500" />
                          ) : null}
                        </button>
                        {o.internalNotes ? (
                          <p className="mt-0.5 max-w-[200px] truncate text-[10.5px] text-amber-700 dark:text-amber-300">
                            Note: {o.internalNotes}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                            {o.paymentMethod}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={o.paymentStatus} />
                            {o.paymentStatus !== "paid" &&
                            ![
                              "cancelled",
                              "returned",
                              "pending_restock_inspection",
                            ].includes(o.orderStatus) ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-5 px-1.5 text-[10.5px] text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
                                title="Mark payment as paid"
                                onClick={() => void markOrderPaid(o.id)}
                              >
                                Mark Paid
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle font-mono font-semibold tabular-nums text-foreground">
                        ৳{o.totalAmount}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                        {latestShipment ? (
                          <div className="space-y-0.5">
                            <button
                              type="button"
                              title="Copy tracking code"
                              onClick={() =>
                                copyText(
                                  latestShipment.trackingCode,
                                  "Tracking Code"
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-mono text-xs font-medium text-foreground hover:underline"
                            >
                              {latestShipment.trackingCode}
                              <Copy className="size-2.5 text-muted-foreground" />
                            </button>
                            <p className="text-[11px] uppercase text-muted-foreground">
                              {latestShipment.courierProvider}
                            </p>
                          </div>
                        ) : ["confirmed", "packed"].includes(o.orderStatus) ? (
                          <BookViaDropdown
                            label="Book via"
                            variant="outline"
                            buttonClassName="h-7 text-xs"
                            onSelect={(provider) =>
                              void bookCourier([o.id], provider)
                            }
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={o.orderStatus} />
                          {o.orderStatus === "pending" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[11px]"
                              title="Confirm order"
                              onClick={() =>
                                void updateOrderStatus(o.id, "confirmed")
                              }
                            >
                              <CheckCircle2 className="size-3" /> Confirm
                            </Button>
                          ) : o.orderStatus === "confirmed" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[11px]"
                              title="Mark packed"
                              onClick={() =>
                                void updateOrderStatus(o.id, "packed")
                              }
                            >
                              <Package className="size-3" /> Pack
                            </Button>
                          ) : o.orderStatus === "shipped" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[11px] text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
                              title="Mark delivered"
                              onClick={() =>
                                void updateOrderStatus(o.id, "delivered")
                              }
                            >
                              <CheckCircle2 className="size-3" /> Delivered
                            </Button>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="relative inline-flex items-center gap-1">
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

                          <button
                            type="button"
                            title="Internal staff note"
                            onClick={() => {
                              setNoteOrder(o);
                              setNoteText(o.internalNotes ?? "");
                            }}
                            className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-border transition-colors hover:bg-secondary ${
                              o.internalNotes
                                ? "text-amber-600 dark:text-amber-300"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <StickyNote className="size-3.5" />
                          </button>

                          <button
                            type="button"
                            title="Duplicate order"
                            onClick={() => {
                              setDuplicatePrefill({
                                customerName: o.customerName,
                                customerPhone: o.customerPhone,
                                shippingAddressLine:
                                  o.shippingAddressJson?.addressLine,
                                items: o.items.map((i) => ({
                                  variantId: i.variantId,
                                  quantity: i.quantity,
                                })),
                              });
                              setCreateOpen(true);
                            }}
                            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          >
                            <CopyPlus className="size-3.5" />
                          </button>

                          <button
                            type="button"
                            title="Print documents"
                            onClick={() =>
                              setPrintMenuOrderId((prev) =>
                                prev === o.id ? null : o.id
                              )
                            }
                            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          >
                            <Printer className="size-3.5" />
                          </button>

                          {printMenuOrderId === o.id ? (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setPrintMenuOrderId(null)}
                              />
                              <div className="absolute top-8 right-0 z-40 w-36 overflow-hidden rounded-xl border border-border bg-card py-1 text-left text-xs shadow-lg">
                                <Link
                                  href={`/admin/print/${o.id}/memo`}
                                  target="_blank"
                                  onClick={() => setPrintMenuOrderId(null)}
                                  className="block px-3 py-1.5 text-foreground hover:bg-secondary"
                                >
                                  Cash Memo (A4/A5)
                                </Link>
                                <Link
                                  href={`/admin/print/${o.id}/pos`}
                                  target="_blank"
                                  onClick={() => setPrintMenuOrderId(null)}
                                  className="block px-3 py-1.5 text-foreground hover:bg-secondary"
                                >
                                  POS Thermal
                                </Link>
                                <Link
                                  href={`/admin/print/${o.id}/packing-slip`}
                                  target="_blank"
                                  onClick={() => setPrintMenuOrderId(null)}
                                  className="block px-3 py-1.5 text-foreground hover:bg-secondary"
                                >
                                  Packing Slip
                                </Link>
                              </div>
                            </>
                          ) : null}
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

      {/* Internal Staff Note Slide-Over */}
      <SlideOverDrawer
        open={Boolean(noteOrder)}
        onClose={() => setNoteOrder(null)}
        size="md"
        title={noteOrder ? `Staff Note · ${noteOrder.orderNumber}` : "Staff Note"}
        subtitle="Internal only, never visible on customer receipts or memos"
      >
        <form onSubmit={(e) => void saveInternalNote(e)} className="space-y-4">
          <textarea
            rows={5}
            placeholder="Record courier call outcome, delivery timing request, or verification details..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className="w-full rounded-xl border border-input bg-card p-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNoteOrder(null)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Save Note
            </Button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Create / Duplicate Manual Order Slide-Over Drawer */}
      <CreateOrderDrawer
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setDuplicatePrefill(null);
        }}
        prefill={duplicatePrefill}
        onCreated={(created: CreatedManualOrder) => {
          toast.success(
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
          <OrderStatusReceipt data={drawerReceipt} mode="admin" />
        ) : null}
      </SlideOverDrawer>
    </div>
  );
}
