"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Coins,
  Copy,
  CornerUpLeft,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Package,
  PackageCheck,
  Printer,
  RotateCcw,
  ShoppingCart,
  Truck,
  Wallet,
} from "lucide-react";
import Logo from "@/components/ui/receipt-04-utils/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type {
  OrderJourneyStep,
  OrderStatusReceiptData,
  ReceiptMode,
} from "@/modules/orders/receipt-mapper";

function formatMoney(value: number, symbol: string): string {
  return `${symbol}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Pending";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getStepIcon(step: OrderJourneyStep) {
  switch (step.key) {
    case "placed":
      return ShoppingCart;
    case "payment":
      return CreditCard;
    case "packed":
      return Package;
    case "shipped":
      return Truck;
    case "delivered":
      return PackageCheck;
    case "cancelled":
      return CircleX;
    case "rto_inspection":
    case "returned_rto":
      return RotateCcw;
    case "return_exchange":
      return CornerUpLeft;
    default:
      return Clock;
  }
}

function getStepStyle(state: OrderJourneyStep["state"]) {
  switch (state) {
    case "completed":
      return {
        node: "bg-teal-500 text-white",
        line: "bg-teal-500",
        ring: "",
      };
    case "current":
      return {
        node: "bg-zinc-900 text-white ring-4 ring-teal-500/20",
        line: "bg-teal-500",
        ring: "border-teal-500",
      };
    case "warning":
      return {
        node: "bg-amber-500 text-white ring-4 ring-amber-500/20",
        line: "bg-amber-400",
        ring: "border-amber-400",
      };
    case "error":
      return {
        node: "bg-red-600 text-white ring-4 ring-red-500/20",
        line: "bg-red-400",
        ring: "border-red-400",
      };
    default:
      return {
        node: "bg-secondary text-muted-foreground",
        line: "bg-border",
        ring: "",
      };
  }
}

function getPaymentBadge(paymentStatus: string) {
  switch (paymentStatus) {
    case "paid":
      return {
        label: "Paid",
        className:
          "bg-teal-500/10 text-teal-700 border-teal-500/20 hover:bg-teal-500/10 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-400/25",
        icon: CircleCheck,
      };
    case "pending_delivery_fee":
      return {
        label: "Pending Delivery Fee",
        className:
          "bg-amber-500/10 text-amber-700 border-amber-500/20 hover:bg-amber-500/10 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25",
        icon: Clock,
      };
    case "refunded":
    case "partially_refunded":
      return {
        label: paymentStatus.replace(/_/g, " "),
        className:
          "bg-sky-500/10 text-sky-700 border-sky-500/20 hover:bg-sky-500/10 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25",
        icon: RotateCcw,
      };
    default:
      return {
        label: paymentStatus.replace(/_/g, " "),
        className:
          "bg-secondary text-foreground border-border hover:bg-secondary dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/10",
        icon: AlertTriangle,
      };
  }
}

export function OrderStatusReceipt({
  data,
  mode = "customer",
  compact = false,
}: {
  data: OrderStatusReceiptData;
  mode?: ReceiptMode;
  compact?: boolean;
}) {
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [showTrackingPanel, setShowTrackingPanel] = React.useState(false);
  const [showAdminCogs, setShowAdminCogs] = React.useState(false);
  const trackingRef = React.useRef<HTMLDivElement>(null);

  const isPrint = mode === "print";
  const sym = data.currencySymbol;
  const paymentBadge = getPaymentBadge(data.paymentStatus);
  const PaymentBadgeIcon = paymentBadge.icon;

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  function handleTrackClick() {
    setShowTrackingPanel((prev) => !prev);
    trackingRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handlePrint() {
    if (mode === "admin" && data.orderId) {
      window.open(`/admin/print/${data.orderId}/memo`, "_blank", "noopener");
      return;
    }
    window.print();
  }

  const totalCogs =
    mode === "admin"
      ? data.items.reduce(
          (sum, item) => sum + (item.costPriceSnapshot ?? 0) * item.quantity,
          0
        )
      : 0;
  const grossMargin =
    mode === "admin" ? data.subtotalAmount - data.discountAmount - totalCogs : 0;

  return (
    <section
      className={`w-full bg-background ${
        compact ? "py-2" : "py-6 lg:py-10"
      } print:bg-white print:py-0`}
    >
      <div
        className={`mx-auto flex w-full max-w-5xl flex-col gap-5 ${
          compact ? "px-0" : "px-4 sm:px-6 lg:px-8"
        } print:max-w-none print:px-0`}
      >
        <div className="flex flex-col gap-5 rounded-3xl bg-muted p-3 sm:p-5 print:rounded-none print:bg-white print:p-0">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Logo
              storeName={data.storeName}
              subtitle={
                mode === "admin"
                  ? "Admin Receipt & Fulfillment Inspection"
                  : mode === "print"
                    ? "Digital Cash Memo / Tax Invoice"
                    : "Order Status & Digital Receipt"
              }
            />

            {!isPrint ? (
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void copyText("order", data.orderNumber)}
                >
                  {copiedKey === "order" ? (
                    <>
                      <Check className="text-teal-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy />
                      <span className="hidden sm:inline">Copy Order #</span>
                    </>
                  )}
                </Button>

                {mode === "admin" ? (
                  <Button
                    type="button"
                    variant={showAdminCogs ? "default" : "outline"}
                    size="sm"
                    onClick={() => setShowAdminCogs((prev) => !prev)}
                  >
                    {showAdminCogs ? <EyeOff /> : <Eye />}
                    <span className="hidden sm:inline">
                      {showAdminCogs ? "Hide COGS" : "Show COGS"}
                    </span>
                  </Button>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrint}
                >
                  <Download />
                  <span className="hidden sm:inline">Save PDF</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Print receipt"
                  onClick={handlePrint}
                >
                  <Printer />
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3">
            {/* KPI Banner */}
            <div className="flex flex-col items-start gap-4 rounded-2xl border border-border/60 bg-card p-5 sm:flex-row sm:items-center sm:justify-between print:border-zinc-300">
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    className={`gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${paymentBadge.className}`}
                  >
                    <PaymentBadgeIcon className="size-3" />
                    {paymentBadge.label}
                  </Badge>
                  <Badge
                    variant="secondary"
                    className="rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                  >
                    {data.orderStatus.replace(/_/g, " ")}
                  </Badge>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    Placed {formatDate(data.createdAt)}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="font-mono text-2xl font-semibold tracking-tight text-foreground">
                    Order {data.orderNumber}
                  </p>
                  {data.linkedExchangeOrderNumber ? (
                    <Badge variant="outline" className="font-mono text-[11px]">
                      Exchange → {data.linkedExchangeOrderNumber}
                    </Badge>
                  ) : null}
                </div>

                <p className="text-sm text-muted-foreground">
                  Recipient:{" "}
                  <span className="font-medium text-foreground">
                    {data.customerName}
                  </span>{" "}
                  ·{" "}
                  <span className="font-mono text-xs text-foreground">
                    {data.customerPhone}
                  </span>
                  {data.customerEmail ? ` · ${data.customerEmail}` : ""}
                </p>
              </div>

              <div className="flex flex-col items-start gap-1 sm:items-end">
                <p className="text-xs font-medium text-muted-foreground">
                  {data.amountDue > 0 ? "Total Payable" : "Total Paid"}
                </p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {formatMoney(data.totalAmount, sym)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {data.paymentMethodLabel}
                </p>
              </div>
            </div>

            {/* Order Journey Timeline */}
            <div
              ref={trackingRef}
              className="flex flex-col gap-5 rounded-2xl border border-border/60 bg-card p-5 print:border-zinc-300"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-base font-medium text-foreground">
                    Order Journey
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Real-time fulfillment &amp; courier milestones
                  </p>
                </div>
                {!isPrint ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="print:hidden"
                    onClick={handleTrackClick}
                  >
                    Track Shipment
                    <ArrowRight />
                  </Button>
                ) : null}
              </div>

              {/* Horizontal timeline - md and up */}
              <div className="hidden items-start justify-between md:flex">
                {data.journeySteps.map((step, index) => {
                  const Icon = getStepIcon(step);
                  const style = getStepStyle(step.state);
                  const prevStep = index > 0 ? data.journeySteps[index - 1] : null;
                  const leftDone =
                    prevStep &&
                    (prevStep.state === "completed" ||
                      prevStep.state === "current");
                  const rightDone =
                    index < data.journeySteps.length - 1 &&
                    step.state === "completed";

                  return (
                    <motion.div
                      key={step.key}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: index * 0.03,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="flex flex-1 flex-col items-center gap-2.5"
                    >
                      <div className="flex w-full items-center gap-2">
                        <div
                          className={`h-px flex-1 ${
                            index === 0
                              ? "bg-transparent"
                              : leftDone
                                ? "bg-teal-500"
                                : "bg-border"
                          }`}
                        />
                        <div
                          className={`relative flex size-9 shrink-0 items-center justify-center rounded-lg ${style.node}`}
                        >
                          <Icon className="size-4" />
                          {step.state === "current" ? (
                            <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-card bg-teal-500" />
                          ) : null}
                        </div>
                        <div
                          className={`h-px flex-1 ${
                            index === data.journeySteps.length - 1
                              ? "bg-transparent"
                              : rightDone
                                ? "bg-teal-500"
                                : "bg-border"
                          }`}
                        />
                      </div>
                      <div className="flex flex-col items-center gap-1 px-1 text-center">
                        <p className="text-xs font-semibold text-foreground">
                          {step.label}
                        </p>
                        {step.metaBadge ? (
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
                            {step.metaBadge}
                          </span>
                        ) : null}
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          {step.timestamp
                            ? formatDate(step.timestamp)
                            : step.description}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Vertical timeline - below md */}
              <div className="flex flex-col md:hidden">
                {data.journeySteps.map((step, index) => {
                  const Icon = getStepIcon(step);
                  const style = getStepStyle(step.state);
                  const isLast = index === data.journeySteps.length - 1;
                  return (
                    <div key={step.key} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <div
                          className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${style.node}`}
                        >
                          <Icon className="size-4" />
                        </div>
                        {!isLast ? (
                          <div
                            className={`my-1 w-px flex-1 ${
                              step.state === "completed"
                                ? "bg-teal-500"
                                : "bg-border"
                            }`}
                          />
                        ) : null}
                      </div>
                      <div className="flex flex-col gap-1 pb-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-foreground">
                            {step.label}
                          </p>
                          {step.metaBadge ? (
                            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium">
                              {step.metaBadge}
                            </span>
                          ) : null}
                        </div>
                        {step.description ? (
                          <p className="text-xs text-muted-foreground">
                            {step.description}
                          </p>
                        ) : null}
                        {step.timestamp ? (
                          <p className="text-[11px] tabular-nums text-muted-foreground">
                            {formatDate(step.timestamp)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Expandable Courier Tracking Details */}
              <AnimatePresence initial={false}>
                {showTrackingPanel ? (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 px-4 py-3 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          Courier:{" "}
                          <span className="uppercase">
                            {data.courierProvider ?? "Not booked yet"}
                          </span>
                          {data.courierStatus ? ` · ${data.courierStatus}` : ""}
                        </p>
                        <p className="text-muted-foreground">
                          Tracking Code:{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {data.trackingCode ?? "Awaiting dispatch"}
                          </span>
                          {data.courierUpdatedAt
                            ? ` · Updated ${formatDate(data.courierUpdatedAt)}`
                            : ""}
                        </p>
                      </div>
                      {data.trackingCode ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void copyText("tracking", data.trackingCode!)
                          }
                        >
                          {copiedKey === "tracking" ? (
                            <>
                              <Check className="text-teal-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy /> Copy Tracking
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Main Content Split */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
              {/* Left: Addresses + Line Items & Financials */}
              <div className="flex flex-1 flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2.5 rounded-2xl border border-border/60 bg-card p-5 print:border-zinc-300">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Ship To
                    </p>
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-medium text-foreground">
                        {data.customerName}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {data.customerPhone}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {data.shippingAddressText}
                      </p>
                      {data.shippingZoneName ? (
                        <Badge
                          variant="secondary"
                          className="mt-1 w-fit text-[11px]"
                        >
                          Zone: {data.shippingZoneName}
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 rounded-2xl border border-border/60 bg-card p-5 print:border-zinc-300">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Courier &amp; Delivery
                    </p>
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-medium uppercase text-foreground">
                        {data.courierProvider ?? "Standard Fulfillment"}
                      </p>
                      {data.trackingCode ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs text-foreground">
                            {data.trackingCode}
                          </span>
                          {!isPrint ? (
                            <button
                              type="button"
                              onClick={() =>
                                void copyText("track-card", data.trackingCode!)
                              }
                              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground print:hidden cursor-pointer"
                              aria-label="Copy tracking code"
                            >
                              {copiedKey === "track-card" ? (
                                <Check className="size-3 text-teal-600" />
                              ) : (
                                <Copy className="size-3" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Tracking will appear once courier is booked
                        </p>
                      )}
                      {data.courierUpdatedAt ? (
                        <p className="text-[11px] tabular-nums text-muted-foreground">
                          Last scan: {formatDate(data.courierUpdatedAt)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Itemized Line Items + Financial Breakdown */}
                <div className="flex flex-col gap-5 rounded-2xl border border-border/60 bg-card p-5 print:border-zinc-300">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col gap-0.5">
                      <p className="text-xs text-muted-foreground">
                        Order Details
                      </p>
                      <p className="text-sm font-medium tabular-nums text-foreground">
                        {data.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                        across {data.items.length} line(s)
                      </p>
                    </div>
                    {mode === "admin" && showAdminCogs ? (
                      <Badge variant="outline" className="tabular-nums text-xs">
                        COGS: {formatMoney(totalCogs, sym)} · Gross Margin:{" "}
                        {formatMoney(grossMargin, sym)}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-3.5">
                    {data.items.map((item) => {
                      const lineCost =
                        (item.costPriceSnapshot ?? 0) * item.quantity;
                      const lineMargin = item.lineTotal - lineCost;
                      return (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-4"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-muted">
                              {item.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.imageUrl}
                                  alt={item.title}
                                  className="size-full object-cover"
                                />
                              ) : (
                                <Package className="size-5 text-muted-foreground" />
                              )}
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <p className="truncate text-sm font-medium text-foreground">
                                {item.title}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {item.variantLabel || "Default"}
                                {item.sku ? (
                                  <>
                                    {" "}
                                    ·{" "}
                                    <span className="font-mono">
                                      {item.sku}
                                    </span>
                                  </>
                                ) : null}
                              </p>
                              {mode === "admin" &&
                              showAdminCogs &&
                              item.costPriceSnapshot !== undefined &&
                              item.costPriceSnapshot !== null ? (
                                <p className="text-[11px] tabular-nums text-emerald-700 dark:text-emerald-300">
                                  Unit Cost:{" "}
                                  {formatMoney(item.costPriceSnapshot, sym)} ·
                                  Line Margin: {formatMoney(lineMargin, sym)}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            <p className="text-sm font-medium text-foreground">
                              {formatMoney(item.lineTotal, sym)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              × {item.quantity} @{" "}
                              {formatMoney(item.unitPrice, sym)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <Separator />

                  <div className="flex flex-col gap-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {formatMoney(data.subtotalAmount, sym)}
                      </span>
                    </div>

                    {data.discountAmount > 0 ? (
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Discount</span>
                        <span className="font-medium tabular-nums text-sky-600 dark:text-sky-400">
                          -{formatMoney(data.discountAmount, sym)}
                        </span>
                      </div>
                    ) : null}

                    {data.walletCreditUsed > 0 ? (
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <Wallet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                          Store Credit Applied
                        </span>
                        <span className="font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
                          -{formatMoney(data.walletCreditUsed, sym)}
                        </span>
                      </div>
                    ) : null}

                    {data.coinsRedeemed > 0 ? (
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <Coins className="size-3.5 text-amber-600 dark:text-amber-400" />
                          Store Coins Redeemed ({data.coinsRedeemed} coins)
                        </span>
                        <span className="font-medium tabular-nums text-amber-700 dark:text-amber-300">
                          -{formatMoney(data.coinDiscountAmount, sym)}
                        </span>
                      </div>
                    ) : null}

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground">
                          Delivery / Shipping Fee
                        </span>
                        {data.paymentStatus === "pending_delivery_fee" ? (
                          <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                            Prepaid Required
                          </span>
                        ) : null}
                      </div>
                      <span className="font-medium tabular-nums text-foreground">
                        {data.shippingFee === 0
                          ? "Free"
                          : formatMoney(data.shippingFee, sym)}
                      </span>
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-foreground">
                      <span className="text-sm font-semibold">
                        Order Total
                      </span>
                      <span className="text-lg font-bold tabular-nums">
                        {formatMoney(data.totalAmount, sym)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                      <span>Paid: {formatMoney(data.amountPaid, sym)}</span>
                      <span>
                        Balance Due:{" "}
                        <strong className="text-foreground">
                          {formatMoney(data.amountDue, sym)}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Sidebar: Payment + Loyalty/Returns + Quick Actions */}
              <div className="flex flex-col gap-3 lg:w-80 lg:shrink-0">
                <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-5 print:border-zinc-300">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Payment Summary
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background shadow-2xs">
                      <CreditCard className="size-4 text-foreground" />
                    </div>
                    <div className="flex flex-col">
                      <p className="text-sm font-medium text-foreground">
                        {data.paymentMethodLabel}
                      </p>
                      <p className="text-xs capitalize text-muted-foreground">
                        Status: {data.paymentStatus.replace(/_/g, " ")}
                      </p>
                    </div>
                  </div>
                </div>

                {data.coinsEarnedLabel || data.returnEligibilityLabel ? (
                  <div className="flex flex-col gap-2.5 rounded-2xl border border-border/60 bg-card p-5 text-xs print:border-zinc-300">
                    <p className="font-medium uppercase tracking-wider text-muted-foreground">
                      Loyalty &amp; Returns
                    </p>
                    {data.coinsEarnedLabel ? (
                      <div className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
                        <Coins className="mt-0.5 size-3.5 shrink-0" />
                        <span>{data.coinsEarnedLabel}</span>
                      </div>
                    ) : null}
                    {data.returnEligibilityLabel ? (
                      <div className="flex items-start gap-2 text-muted-foreground">
                        <CornerUpLeft className="mt-0.5 size-3.5 shrink-0" />
                        <span>{data.returnEligibilityLabel}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {!isPrint ? (
                  <div className="flex flex-col gap-2.5 print:hidden">
                    <button
                      type="button"
                      onClick={handleTrackClick}
                      className="flex items-center justify-between rounded-xl border border-border/60 bg-card p-3.5 text-left transition-colors hover:bg-accent cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center justify-center rounded-lg bg-blue-500/10 p-2 text-blue-600">
                          <Truck className="size-4" />
                        </div>
                        <span className="text-sm font-medium text-foreground">
                          Track Shipment
                        </span>
                      </div>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </button>

                    <button
                      type="button"
                      onClick={handlePrint}
                      className="flex items-center justify-between rounded-xl border border-border/60 bg-card p-3.5 text-left transition-colors hover:bg-accent cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center justify-center rounded-lg bg-teal-500/10 p-2 text-teal-600">
                          <Printer className="size-4" />
                        </div>
                        <span className="text-sm font-medium text-foreground">
                          Print Cash Memo
                        </span>
                      </div>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </button>

                    {mode === "admin" && data.orderId ? (
                      <>
                        <Link
                          href={`/admin/print/${data.orderId}/pos`}
                          target="_blank"
                          className="flex items-center justify-between rounded-xl border border-border/60 bg-card p-3.5 text-left transition-colors hover:bg-accent"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex items-center justify-center rounded-lg bg-orange-500/10 p-2 text-orange-600">
                              <Printer className="size-4" />
                            </div>
                            <span className="text-sm font-medium text-foreground">
                              80mm POS Thermal
                            </span>
                          </div>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </Link>
                        <Link
                          href={`/admin/print/${data.orderId}/packing-slip`}
                          target="_blank"
                          className="flex items-center justify-between rounded-xl border border-border/60 bg-card p-3.5 text-left transition-colors hover:bg-accent"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex items-center justify-center rounded-lg bg-sky-500/10 p-2 text-sky-600">
                              <Package className="size-4" />
                            </div>
                            <span className="text-sm font-medium text-foreground">
                              Warehouse Packing Slip
                            </span>
                          </div>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </Link>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-center py-1">
            <p className="text-center text-xs text-muted-foreground">
              Order &amp; delivery updates are linked to{" "}
              <span className="font-mono font-medium text-foreground">
                {data.customerPhone}
              </span>
              .
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Sample receipt payload for instant visual preview in `/admin/orders`
 * even before placing live test orders.
 */
export const SAMPLE_ORDER_RECEIPT_DATA: OrderStatusReceiptData = {
  storeName: "Headless Commerce",
  currencySymbol: "৳",
  orderNumber: "ORD-261204-A9F2C1",
  createdAt: new Date("2026-12-04T09:42:00Z").toISOString(),
  orderStatus: "shipped",
  paymentStatus: "paid",
  paymentMethodLabel: "Hybrid (Wallet + Online)",
  customerName: "Arafat Rahman",
  customerPhone: "+8801712345678",
  customerEmail: "arafat@example.com",
  shippingAddressText: "House 24, Road 7, Dhanmondi, Dhaka 1205",
  shippingZoneName: "Inside Dhaka",
  courierProvider: "steadfast",
  trackingCode: "SF-84B92E1A",
  courierStatus: "in_transit",
  courierUpdatedAt: new Date("2026-12-04T15:18:00Z").toISOString(),
  items: [
    {
      id: "sample-1",
      title: "Studio ANC Wireless Headphones",
      variantLabel: "Midnight Black · 210g",
      sku: "AUDIO-ANC-BLK",
      imageUrl:
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=240&q=80",
      quantity: 1,
      unitPrice: 4500,
      lineTotal: 4500,
      costPriceSnapshot: 2900,
    },
    {
      id: "sample-2",
      title: "Minimalist Canvas Overshirt",
      variantLabel: "Sand Beige · Size L",
      sku: "APP-OVS-L-BGE",
      imageUrl:
        "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=240&q=80",
      quantity: 2,
      unitPrice: 1850,
      lineTotal: 3700,
      costPriceSnapshot: 1050,
    },
  ],
  subtotalAmount: 8200,
  discountAmount: 200,
  walletCreditUsed: 500,
  coinsRedeemed: 100,
  coinDiscountAmount: 100,
  shippingFee: 70,
  totalAmount: 7470,
  amountPaid: 7470,
  amountDue: 0,
  coinsEarnedLabel: "Earn 82 Loyalty Coins upon delivery",
  returnEligibilityLabel: "7-day return/exchange window starts on delivery",
  journeySteps: [
    {
      key: "placed",
      label: "Order Placed",
      description: "Order received by store",
      timestamp: new Date("2026-12-04T09:42:00Z").toISOString(),
      state: "completed",
    },
    {
      key: "payment",
      label: "Payment Verified",
      description: "Full payment confirmed",
      timestamp: new Date("2026-12-04T09:43:00Z").toISOString(),
      state: "completed",
    },
    {
      key: "packed",
      label: "Packed & Ready",
      description: "Packed at Main Warehouse",
      timestamp: new Date("2026-12-04T12:15:00Z").toISOString(),
      state: "completed",
    },
    {
      key: "shipped",
      label: "Shipped / In Transit",
      description: "STEADFAST · in_transit",
      timestamp: new Date("2026-12-04T15:18:00Z").toISOString(),
      state: "current",
      metaBadge: "SF-84B92E1A",
    },
    {
      key: "delivered",
      label: "Delivered",
      description: "Estimated within 24–48h",
      timestamp: null,
      state: "upcoming",
    },
  ],
};
