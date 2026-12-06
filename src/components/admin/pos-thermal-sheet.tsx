"use client";

import * as React from "react";
import type { OrderStatusReceiptData } from "@/modules/orders/receipt-mapper";
import { PrintToolbar } from "@/components/admin/print-toolbar";
import { PrintBarcode } from "@/components/admin/print-barcode";

type RollWidth = "80" | "58";

function formatMoney(amount: number, sym: string): string {
  return `${sym}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
  const time = d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${date} ${time}`;
}

export interface PosStoreContactInfo {
  supportPhone?: string;
  storeAddress?: string;
  websiteUrl?: string;
  taxId?: string;
}

export function PosThermalSheet({
  orderId,
  data,
  returnWindowDays,
  storeContact,
}: {
  orderId: string;
  data: OrderStatusReceiptData;
  returnWindowDays: number;
  storeContact?: PosStoreContactInfo;
}) {
  const [rollWidth, setRollWidth] = React.useState<RollWidth>("80");
  const is58 = rollWidth === "58";
  const sym = data.currencySymbol;
  const totalQty = data.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div
      className="min-h-screen bg-[#F4F4F5] px-4 py-6 text-black print:min-h-0 print:bg-white print:p-0"
      style={{
        backgroundImage:
          "radial-gradient(rgba(10, 10, 10, 0.08) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
    >
      <style>{`
        @page {
          size: ${rollWidth}mm auto;
          margin: 0;
        }
        @media print {
          html, body {
            width: ${rollWidth}mm !important;
            background: #FFFFFF !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* Floating Framer-Style Studio Bar (hides on print) */}
      <div className="mx-auto max-w-2xl">
        <PrintToolbar
          orderId={orderId}
          activeDoc="pos"
          label={`Print ${rollWidth}mm Receipt`}
          sizeOptions={[
            { value: "80", label: "80mm" },
            { value: "58", label: "58mm" },
          ]}
          selectedSize={rollWidth}
          onSizeChange={(v) => setRollWidth(v as RollWidth)}
        />
      </div>

      {/* Thermal Paper Roll Preview Container */}
      <div
        className={`mx-auto transition-[max-width] duration-200 print:mx-0 print:max-w-none ${
          is58 ? "max-w-[58mm]" : "max-w-[80mm]"
        }`}
      >
        {/* Subtle serrated paper top edge (screen preview only) */}
        <div
          aria-hidden="true"
          className="h-2 w-full bg-white print:hidden"
          style={{
            backgroundImage:
              "linear-gradient(135deg, #F4F4F5 50%, transparent 50%), linear-gradient(225deg, #F4F4F5 50%, transparent 50%)",
            backgroundSize: "8px 8px",
            backgroundRepeat: "repeat-x",
          }}
        />

        {/* Actual Printable Thermal Slip (pure monochrome black on white) */}
        <article
          className={`bg-white font-mono text-black shadow-[0_16px_44px_rgba(0,0,0,0.09)] print:shadow-none ${
            is58
              ? "px-[3mm] pt-[3mm] pb-6 text-[9.5px] leading-[1.32] print:w-[58mm] print:pb-8"
              : "px-[4mm] pt-[4mm] pb-6 text-[11px] leading-[1.38] print:w-[80mm] print:pb-8"
          }`}
        >
          {/* 1. Centered Minimal Brand Header */}
          <header className="border-b border-dashed border-black pb-2.5 text-center">
            <div className="mx-auto mb-1.5 flex h-6 w-6 items-center justify-center border-[1.5px] border-black font-sans text-xs font-black tracking-tight text-black">
              {data.storeName.slice(0, 1).toUpperCase()}
            </div>
            <p
              className={`font-sans font-extrabold uppercase tracking-[0.14em] text-black ${
                is58 ? "text-[11px]" : "text-[13px]"
              }`}
            >
              {data.storeName}
            </p>
            <p className="mt-0.5 text-[9px] uppercase tracking-[0.18em]">
              POS Cash Receipt
            </p>
            {storeContact?.supportPhone || storeContact?.websiteUrl ? (
              <p className="mt-0.5 text-[9px]">
                {[storeContact.supportPhone, storeContact.websiteUrl]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
            {storeContact?.taxId ? (
              <p className="text-[8.5px]">BIN: {storeContact.taxId}</p>
            ) : null}
          </header>

          {/* 2. Transaction Metadata (Clean 2-Col Split) */}
          <section className="space-y-0.5 border-b border-dashed border-black py-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="uppercase">Order</span>
              <span className="font-bold">{data.orderNumber}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="uppercase">Date</span>
              <span className="tabular-nums">
                {formatCompactDateTime(data.createdAt)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="uppercase">Method</span>
              <span className="uppercase">{data.paymentMethodLabel}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="uppercase">Status</span>
              <span className="uppercase">
                {data.orderStatus.replace(/_/g, " ")}
              </span>
            </div>
          </section>

          {/* 3. Customer & Delivery Block */}
          <section className="space-y-0.5 border-b border-dashed border-black py-2">
            <p className="font-bold">{data.customerName}</p>
            <p className="tabular-nums">{data.customerPhone}</p>
            <p className="break-words leading-snug">
              {data.shippingAddressText}
            </p>
            {data.courierProvider || data.trackingCode ? (
              <p className="pt-0.5 text-[9.5px] uppercase">
                {data.courierProvider ?? "Courier"}:{" "}
                <span className="font-bold">{data.trackingCode ?? "—"}</span>
              </p>
            ) : null}
          </section>

          {/* 4. Itemized Body (42-char safe on 80mm, 32-char safe on 58mm) */}
          <section className="border-b border-dashed border-black py-2">
            <div className="mb-1.5 flex items-center justify-between border-b border-black pb-1 text-[9px] font-bold uppercase tracking-[0.1em]">
              <span>Item</span>
              <span>Amount</span>
            </div>

            <div className="space-y-2">
              {data.items.map((item) => (
                <div key={item.id}>
                  <p className="font-bold leading-snug">
                    {item.title}
                    {item.variantLabel ? ` (${item.variantLabel})` : ""}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="truncate">
                      {item.quantity} x {formatMoney(item.unitPrice, sym)}
                      {!is58 && item.sku ? ` · ${item.sku}` : ""}
                    </span>
                    <span className="shrink-0 font-bold">
                      {formatMoney(item.lineTotal, sym)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-dotted border-black pt-1 text-[9.5px] uppercase">
              <span>Items: {data.items.length}</span>
              <span>Total Qty: {totalQty}</span>
            </div>
          </section>

          {/* 5. Totals & Settlement */}
          <section className="space-y-1 border-b border-dashed border-black py-2 tabular-nums">
            <div className="flex items-baseline justify-between">
              <span>Subtotal</span>
              <span>{formatMoney(data.subtotalAmount, sym)}</span>
            </div>

            {data.discountAmount > 0 ? (
              <div className="flex items-baseline justify-between">
                <span>Promo Discount</span>
                <span>-{formatMoney(data.discountAmount, sym)}</span>
              </div>
            ) : null}

            {data.walletCreditUsed > 0 ? (
              <div className="flex items-baseline justify-between">
                <span>Store Credit</span>
                <span>-{formatMoney(data.walletCreditUsed, sym)}</span>
              </div>
            ) : null}

            {data.coinDiscountAmount > 0 ? (
              <div className="flex items-baseline justify-between">
                <span>Coins ({data.coinsRedeemed})</span>
                <span>-{formatMoney(data.coinDiscountAmount, sym)}</span>
              </div>
            ) : null}

            <div className="flex items-baseline justify-between">
              <span>Delivery</span>
              <span>
                {data.shippingFee > 0
                  ? formatMoney(data.shippingFee, sym)
                  : "FREE"}
              </span>
            </div>

            {/* Grand Total */}
            <div
              className={`my-1.5 flex items-baseline justify-between border-y border-black py-1.5 font-bold ${
                is58 ? "text-[11px]" : "text-[13px]"
              }`}
            >
              <span>TOTAL</span>
              <span>{formatMoney(data.totalAmount, sym)}</span>
            </div>

            <div className="flex items-baseline justify-between text-[10px]">
              <span>Paid</span>
              <span>{formatMoney(data.amountPaid, sym)}</span>
            </div>

            {/* Rider / Cashier Callout */}
            {data.amountDue > 0 ? (
              <div className="mt-1.5 flex items-baseline justify-between bg-black px-2 py-1.5 font-bold text-white">
                <span className="uppercase tracking-[0.06em]">COD Collect</span>
                <span>{formatMoney(data.amountDue, sym)}</span>
              </div>
            ) : (
              <div className="mt-1.5 border border-black py-1 text-center text-[10px] font-bold uppercase tracking-[0.14em]">
                ★ Paid In Full ★
              </div>
            )}
          </section>

          {/* 6. Omnichannel Barcode & Footer */}
          <footer className="pt-3 text-center">
            <div className="mx-auto max-w-[92%]">
              <PrintBarcode value={data.orderNumber} height={is58 ? 28 : 34} />
            </div>

            {data.coinsEarnedLabel ? (
              <p className="mt-2 text-[9.5px] font-bold">
                {data.coinsEarnedLabel}
              </p>
            ) : null}

            <p className="mt-1.5 text-[9px] leading-snug">
              Returns accepted within {returnWindowDays} days with this receipt.
            </p>
            <p className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.1em]">
              Thank you for shopping!
            </p>
          </footer>
        </article>

        {/* Subtle serrated paper bottom edge (screen preview only) */}
        <div
          aria-hidden="true"
          className="h-2 w-full bg-white print:hidden"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #F4F4F5 50%, transparent 50%), linear-gradient(315deg, #F4F4F5 50%, transparent 50%)",
            backgroundSize: "8px 8px",
            backgroundRepeat: "repeat-x",
          }}
        />
      </div>
    </div>
  );
}
