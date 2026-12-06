"use client";

import * as React from "react";
import type { OrderStatusReceiptData } from "@/modules/orders/receipt-mapper";
import { PrintToolbar } from "@/components/admin/print-toolbar";
import { PrintBarcode } from "@/components/admin/print-barcode";

type PaperSize = "a4" | "a5";

function formatMoney(amount: number, sym: string): string {
  return `${sym}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: "" };
  return {
    date: d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

function getPaymentStamp(data: OrderStatusReceiptData): {
  label: string;
  inverted: boolean;
} {
  if (data.paymentStatus === "refunded") {
    return { label: "REFUNDED", inverted: false };
  }
  if (data.paymentStatus === "partially_refunded") {
    return { label: "PARTIAL REFUND", inverted: false };
  }
  if (data.amountDue <= 0) {
    return { label: "PAID IN FULL", inverted: true };
  }
  if (data.amountPaid > 0) {
    return { label: "PARTIAL · COD DUE", inverted: false };
  }
  return { label: "COD · COLLECT DUE", inverted: false };
}

export interface StoreContactInfo {
  supportPhone?: string;
  supportEmail?: string;
  storeAddress?: string;
  websiteUrl?: string;
  taxId?: string;
}

export function CashMemoSheet({
  orderId,
  data,
  currencyCode,
  returnWindowDays,
  storeContact,
}: {
  orderId: string;
  data: OrderStatusReceiptData;
  currencyCode: string;
  returnWindowDays: number;
  storeContact?: StoreContactInfo;
}) {
  const [paperSize, setPaperSize] = React.useState<PaperSize>("a4");
  const isCompact = paperSize === "a5";
  const sym = data.currencySymbol;
  const { date, time } = formatDateTime(data.createdAt);
  const stamp = getPaymentStamp(data);
  const totalQty = data.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      className="min-h-screen bg-[#F4F4F5] px-4 py-6 text-[#0A0A0A] print:min-h-0 print:bg-white print:p-0"
      style={{
        backgroundImage:
          "radial-gradient(rgba(10, 10, 10, 0.08) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
    >
      <style>{`
        @page {
          size: ${isCompact ? "A5 portrait" : "A4 portrait"};
          margin: ${isCompact ? "8mm" : "12mm"};
        }
        @media print {
          html, body {
            background: #FFFFFF !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .memo-table thead {
            display: table-header-group;
          }
          .memo-table tr, .memo-avoid-break {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* Floating Framer-Style Studio Bar (hides on print) */}
      <div className={isCompact ? "mx-auto max-w-[148mm]" : "mx-auto max-w-[210mm]"}>
        <PrintToolbar
          orderId={orderId}
          activeDoc="memo"
          label={`Print / Save ${paperSize.toUpperCase()} PDF`}
          sizeOptions={[
            { value: "a4", label: "A4" },
            { value: "a5", label: "A5" },
          ]}
          selectedSize={paperSize}
          onSizeChange={(v) => setPaperSize(v as PaperSize)}
        />
      </div>

      {/* Swiss Editorial Cash Memo Sheet */}
      <article
        className={`mx-auto bg-white text-[#0A0A0A] ring-1 ring-zinc-200/90 shadow-[0_24px_60px_rgba(0,0,0,0.06)] print:max-w-none print:shadow-none print:ring-0 ${
          isCompact
            ? "max-w-[148mm] px-6 py-7 print:px-0 print:py-0"
            : "max-w-[210mm] px-10 py-11 print:px-0 print:py-0"
        }`}
      >
        {/* 1. Asymmetric Editorial Header */}
        <header
          className={`flex items-end justify-between gap-6 border-b-2 border-[#0A0A0A] ${
            isCompact ? "pb-4 mb-5" : "pb-6 mb-7"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex shrink-0 items-center justify-center bg-[#0A0A0A] font-bold text-white ${
                  isCompact ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm"
                }`}
              >
                {data.storeName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h2
                  className={`truncate font-bold tracking-[-0.03em] text-[#0A0A0A] ${
                    isCompact ? "text-base" : "text-xl"
                  }`}
                >
                  {data.storeName}
                </h2>
                <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-zinc-500">
                  Official Cash Memo · {currencyCode}
                  {storeContact?.taxId ? ` · BIN: ${storeContact.taxId}` : ""}
                </p>
                {storeContact?.storeAddress || storeContact?.supportPhone ? (
                  <p className="mt-0.5 text-[10.5px] text-zinc-600">
                    {[
                      storeContact.storeAddress,
                      storeContact.supportPhone,
                      storeContact.websiteUrl,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <h1
              className={`font-bold leading-none tracking-[-0.045em] text-[#0A0A0A] ${
                isCompact ? "text-xl" : "text-[32px]"
              }`}
            >
              CASH MEMO
            </h1>
            <div className="mt-2 flex items-center justify-end gap-2">
              <span className="font-mono text-[11px] font-medium tracking-[0.04em] text-zinc-600">
                NO // {data.orderNumber}
              </span>
              <span
                className={`inline-block border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] ${
                  stamp.inverted
                    ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                    : "border-[#0A0A0A] bg-white text-[#0A0A0A]"
                }`}
              >
                {stamp.label}
              </span>
            </div>
          </div>
        </header>

        {/* 2. Swiss 4-Column Metadata Strip */}
        <section
          className={`grid border-b border-zinc-300 ${
            isCompact
              ? "grid-cols-2 gap-4 pb-4 mb-5"
              : "grid-cols-12 gap-5 pb-6 mb-7"
          }`}
        >
          {/* Billed & Shipped To */}
          <div className={isCompact ? "" : "col-span-4"}>
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Billed &amp; Shipped To
            </p>
            <p className="mt-1.5 text-[13px] font-semibold text-[#0A0A0A]">
              {data.customerName}
            </p>
            <p className="font-mono text-[11px] text-zinc-700">
              {data.customerPhone}
            </p>
            {data.customerEmail ? (
              <p className="truncate text-[11px] text-zinc-500">
                {data.customerEmail}
              </p>
            ) : null}
            <p className="mt-1.5 text-[11.5px] leading-snug text-zinc-700">
              {data.shippingAddressText}
            </p>
            {data.shippingZoneName ? (
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500">
                Zone: {data.shippingZoneName}
              </p>
            ) : null}
          </div>

          {/* Document Details */}
          <div className={isCompact ? "" : "col-span-3"}>
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Document Details
            </p>
            <dl className="mt-1.5 space-y-1.5 text-[11.5px]">
              <div>
                <dt className="text-[10px] text-zinc-500">Issued Date</dt>
                <dd className="font-mono font-medium text-[#0A0A0A]">
                  {date} {time ? `· ${time}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-zinc-500">Payment Method</dt>
                <dd className="font-medium text-[#0A0A0A]">
                  {data.paymentMethodLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-zinc-500">Order Status</dt>
                <dd className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#0A0A0A]">
                  {data.orderStatus.replace(/_/g, " ")}
                </dd>
              </div>
            </dl>
          </div>

          {/* Dispatch & Courier */}
          <div className={isCompact ? "" : "col-span-2"}>
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Dispatch
            </p>
            <dl className="mt-1.5 space-y-1.5 text-[11.5px]">
              <div>
                <dt className="text-[10px] text-zinc-500">Courier</dt>
                <dd className="font-medium uppercase text-[#0A0A0A]">
                  {data.courierProvider ?? "Standard"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-zinc-500">Tracking</dt>
                <dd className="break-all font-mono text-[11px] text-[#0A0A0A]">
                  {data.trackingCode ?? "Pending"}
                </dd>
              </div>
              {data.linkedExchangeOrderNumber ? (
                <div>
                  <dt className="text-[10px] text-zinc-500">Exchange Ref</dt>
                  <dd className="font-mono text-[11px] text-[#0A0A0A]">
                    {data.linkedExchangeOrderNumber}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          {/* Settlement Highlight Box */}
          <div
            className={`flex flex-col justify-between border-l-2 border-[#0A0A0A] bg-[#F4F4F5] px-3.5 py-3 ${
              isCompact ? "" : "col-span-3"
            }`}
          >
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                {data.amountDue > 0 ? "Cash To Collect" : "Total Settled"}
              </p>
              <p
                className={`mt-1 font-mono font-bold tabular-nums tracking-tight text-[#0A0A0A] ${
                  isCompact ? "text-lg" : "text-2xl"
                }`}
              >
                {formatMoney(
                  data.amountDue > 0 ? data.amountDue : data.totalAmount,
                  sym
                )}
              </p>
            </div>
            <div className="mt-2.5 border-t border-zinc-300/80 pt-2 font-mono text-[10px] text-zinc-600">
              <span>{data.items.length} line(s)</span>
              <span className="mx-1.5">·</span>
              <span>{totalQty} unit(s)</span>
            </div>
          </div>
        </section>

        {/* 3. Hairline Itemized Table */}
        <section className={isCompact ? "mb-6" : "mb-8"}>
          <table className="memo-table w-full border-collapse text-left">
            <thead>
              <tr className="border-b-[1.5px] border-[#0A0A0A] font-mono text-[9.5px] uppercase tracking-[0.12em] text-zinc-600">
                <th className="w-8 pb-2.5 font-semibold">#</th>
                <th className="pb-2.5 font-semibold">Item &amp; Specification</th>
                <th className="w-14 pb-2.5 text-right font-semibold">Qty</th>
                <th className="w-24 pb-2.5 text-right font-semibold">Unit</th>
                <th className="w-28 pb-2.5 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {data.items.map((item, index) => (
                <tr key={item.id}>
                  <td className="py-3 align-top font-mono text-[11px] tabular-nums text-zinc-400">
                    {String(index + 1).padStart(2, "0")}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <p
                      className={`font-semibold text-[#0A0A0A] ${
                        isCompact ? "text-[12px]" : "text-[13px]"
                      }`}
                    >
                      {item.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                      {item.variantLabel ? <span>{item.variantLabel}</span> : null}
                      {item.sku ? (
                        <span className="font-mono text-[10px] text-zinc-500">
                          SKU: {item.sku}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="py-3 align-top text-right font-mono text-[12px] font-medium tabular-nums text-[#0A0A0A]">
                    {item.quantity}
                  </td>
                  <td className="py-3 align-top text-right font-mono text-[12px] tabular-nums text-zinc-700">
                    {formatMoney(item.unitPrice, sym)}
                  </td>
                  <td className="py-3 align-top text-right font-mono text-[12px] font-semibold tabular-nums text-[#0A0A0A]">
                    {formatMoney(item.lineTotal, sym)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 4. Split Footer: Verification & Signatures (Left) + Financial Ledger (Right) */}
        <section
          className={`memo-avoid-break grid items-start ${
            isCompact ? "grid-cols-1 gap-6" : "grid-cols-12 gap-8"
          }`}
        >
          {/* Left: Barcode, Policy, Signatures */}
          <div className={`space-y-4 ${isCompact ? "order-2" : "col-span-6"}`}>
            <div className="inline-block border border-zinc-200 px-3 py-2.5">
              <PrintBarcode value={data.orderNumber} height={isCompact ? 30 : 36} />
            </div>

            <div className="space-y-1 text-[11px] leading-relaxed text-zinc-600">
              {data.coinsEarnedLabel ? (
                <p className="font-mono text-[10.5px] font-medium text-[#0A0A0A]">
                  ★ {data.coinsEarnedLabel}
                </p>
              ) : null}
              <p>
                {data.returnEligibilityLabel ??
                  `Returns & exchanges accepted within ${returnWindowDays} days of delivery with original packaging and this cash memo.`}
              </p>
            </div>

            {/* Signature Hairlines */}
            <div className="grid grid-cols-2 gap-6 pt-5">
              <div>
                <div className="border-b border-zinc-400 pb-6" />
                <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                  Prepared By
                </p>
              </div>
              <div>
                <div className="border-b border-zinc-400 pb-6" />
                <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                  Customer Signature
                </p>
              </div>
            </div>
          </div>

          {/* Right: Financial Ledger */}
          <div className={isCompact ? "order-1" : "col-span-6"}>
            <div className="space-y-2 text-[12px]">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                <span className="text-zinc-600">Subtotal</span>
                <span className="font-mono tabular-nums text-[#0A0A0A]">
                  {formatMoney(data.subtotalAmount, sym)}
                </span>
              </div>

              {data.discountAmount > 0 ? (
                <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                  <span className="text-zinc-600">Promo Discount</span>
                  <span className="font-mono tabular-nums text-[#0A0A0A]">
                    -{formatMoney(data.discountAmount, sym)}
                  </span>
                </div>
              ) : null}

              {data.walletCreditUsed > 0 ? (
                <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                  <span className="text-zinc-600">Store Credit Applied</span>
                  <span className="font-mono tabular-nums text-[#0A0A0A]">
                    -{formatMoney(data.walletCreditUsed, sym)}
                  </span>
                </div>
              ) : null}

              {data.coinDiscountAmount > 0 ? (
                <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                  <span className="text-zinc-600">
                    Reward Coins ({data.coinsRedeemed.toLocaleString()} pts)
                  </span>
                  <span className="font-mono tabular-nums text-[#0A0A0A]">
                    -{formatMoney(data.coinDiscountAmount, sym)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                <span className="text-zinc-600">Delivery Charge</span>
                <span className="font-mono tabular-nums text-[#0A0A0A]">
                  {data.shippingFee > 0
                    ? formatMoney(data.shippingFee, sym)
                    : "FREE"}
                </span>
              </div>

              {/* Grand Total */}
              <div className="flex items-baseline justify-between border-b-2 border-[#0A0A0A] py-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A0A0A]">
                  Grand Total
                </span>
                <span
                  className={`font-mono font-bold tabular-nums tracking-tight text-[#0A0A0A] ${
                    isCompact ? "text-base" : "text-xl"
                  }`}
                >
                  {formatMoney(data.totalAmount, sym)}
                </span>
              </div>

              {/* Paid & Balance Due */}
              <div className="space-y-1.5 pt-1 text-[11.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600">Amount Paid</span>
                  <span className="font-mono font-medium tabular-nums text-[#0A0A0A]">
                    {formatMoney(data.amountPaid, sym)}
                  </span>
                </div>

                {data.amountDue > 0 ? (
                  <div className="mt-2 flex items-center justify-between bg-[#0A0A0A] px-3 py-2 text-white">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]">
                      Balance Due (COD)
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {formatMoney(data.amountDue, sym)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-zinc-600">
                    <span>Balance Due</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(0, sym)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Minimal Editorial Footer */}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 font-mono text-[9.5px] uppercase tracking-[0.1em] text-zinc-400">
          <span>{data.storeName} · Computer-Generated Cash Memo</span>
          <span>Ref: {data.orderNumber}</span>
        </footer>
      </article>
    </div>
  );
}
