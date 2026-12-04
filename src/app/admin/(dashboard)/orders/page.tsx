"use client";

import * as React from "react";
import Link from "next/link";
import { Printer, RotateCcw, Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";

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

export default function AdminOrdersPage() {
  const [orders, setOrders] = React.useState<AdminOrder[]>([]);
  const [statusFilter, setStatusFilter] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [courierProvider, setCourierProvider] = React.useState("steadfast");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      setOrders(await adminFetch<AdminOrder[]>(`/api/admin/orders${qs}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    }
  }, [statusFilter]);

  React.useEffect(() => {
    void load();
  }, [load]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
            Orders &amp; Fulfillment Board
          </h1>
          <p className="text-sm text-zinc-500">
            1-click courier booking, RTO restock inspection, and printable POS receipts, cash memos, and packing slips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-44"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="pending_delivery_fee">Pending Delivery Fee</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="packed">Packed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="pending_restock_inspection">
              Pending Restock Inspection (RTO)
            </option>
            <option value="returned">Returned</option>
            <option value="exchanged">Exchanged</option>
            <option value="cancelled">Cancelled</option>
          </Select>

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

          <Button
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={() => void bookCourier(selectedIds)}
          >
            <Truck className="h-3.5 w-3.5" /> Book Selected ({selectedIds.length})
          </Button>
        </div>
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
          <CardTitle>Orders ({orders.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {orders.length === 0 ? (
            <p className="text-xs text-zinc-500">No orders found.</p>
          ) : (
            orders.map((o) => {
              const checked = selectedIds.includes(o.id);
              return (
                <div
                  key={o.id}
                  className="rounded-lg border border-zinc-200 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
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
                      <span className="font-mono text-sm font-semibold text-zinc-950">
                        {o.orderNumber}
                      </span>
                      <Badge variant="secondary">{o.orderStatus}</Badge>
                      <Badge variant={o.paymentStatus === "paid" ? "success" : "warning"}>
                        {o.paymentMethod.toUpperCase()} · {o.paymentStatus}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {["confirmed", "packed"].includes(o.orderStatus) ? (
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 text-xs"
                          onClick={() => void bookCourier([o.id])}
                        >
                          <Truck className="h-3 w-3" /> 1-Click Book
                        </Button>
                      ) : null}

                      {o.orderStatus === "pending_restock_inspection" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-xs"
                          onClick={() => void confirmFullRtoRestock(o)}
                        >
                          <RotateCcw className="h-3 w-3" /> Confirm RTO Restock
                        </Button>
                      ) : null}

                      <Link
                        href={`/admin/print/${o.id}/pos`}
                        target="_blank"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Printer className="h-3 w-3" /> POS
                      </Link>
                      <Link
                        href={`/admin/print/${o.id}/memo`}
                        target="_blank"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Printer className="h-3 w-3" /> Memo
                      </Link>
                      <Link
                        href={`/admin/print/${o.id}/packing-slip`}
                        target="_blank"
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Printer className="h-3 w-3" /> Packing
                      </Link>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-600">
                    <span>
                      {o.customerName} ({o.customerPhone}) · {o.items.length} item(s)
                    </span>
                    <span className="font-semibold text-zinc-950">
                      Total: ৳{o.totalAmount}
                    </span>
                  </div>

                  {o.shipments.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {o.shipments.map((s) => (
                        <Badge key={s.id} variant="secondary">
                          {s.courierProvider.toUpperCase()}: {s.trackingCode} ({s.courierStatus})
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
