import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { getOrderDetailById } from "@/modules/orders/orders.service";
import { PrintToolbar } from "@/components/admin/print-toolbar";

export default async function CashMemoPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const session = await getCurrentAdmin();
  if (!session) redirect("/admin/login");

  const { orderId } = await params;
  const [order, settings] = await Promise.all([
    getOrderDetailById(orderId),
    getStoreSettings(),
  ]);

  const sym = settings.currencySymbol;

  return (
    <div className="min-h-screen bg-zinc-100 p-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl rounded-xl bg-white p-8 shadow-sm print:shadow-none">
        <PrintToolbar label="Print / Save PDF Cash Memo" />

        <div className="flex items-start justify-between border-b border-zinc-200 pb-6">
          <div>
            <h1 className="text-2xl font-bold text-zinc-950">{settings.storeName}</h1>
            <p className="text-xs text-zinc-500">Digital Cash Memo / Invoice</p>
          </div>
          <div className="text-right text-xs">
            <p className="text-sm font-semibold text-zinc-950">{order.orderNumber}</p>
            <p className="text-zinc-500">Date: {order.createdAt.toLocaleDateString()}</p>
            <p className="text-zinc-500">Status: {order.orderStatus}</p>
            <p className="text-zinc-500">Payment: {order.paymentStatus}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 py-6 text-xs">
          <div>
            <p className="font-semibold uppercase text-zinc-500">Billed / Shipped To</p>
            <p className="mt-1 font-medium text-zinc-900">
              {order.shippingAddressJson.recipientName}
            </p>
            <p className="text-zinc-700">{order.shippingAddressJson.phone}</p>
            <p className="text-zinc-700">{order.shippingAddressJson.addressLine}</p>
          </div>
          <div className="text-right">
            <p className="font-semibold uppercase text-zinc-500">Courier Tracking</p>
            {order.shipments.length > 0 ? (
              order.shipments.map((s) => (
                <p key={s.id} className="mt-1 font-mono text-zinc-900">
                  {s.courierProvider.toUpperCase()}: {s.trackingCode}
                </p>
              ))
            ) : (
              <p className="mt-1 text-zinc-500">Not yet booked</p>
            )}
          </div>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-y border-zinc-200 bg-zinc-50 text-zinc-600">
              <th className="py-2.5 pl-2">Item</th>
              <th className="py-2.5">SKU</th>
              <th className="py-2.5 text-right">Qty</th>
              <th className="py-2.5 text-right">Unit Price</th>
              <th className="py-2.5 pr-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-2.5 pl-2">
                  <p className="font-medium text-zinc-900">{item.productTitleSnapshot}</p>
                  <p className="text-[11px] text-zinc-500">{item.variantLabelSnapshot}</p>
                </td>
                <td className="py-2.5 font-mono text-zinc-600">{item.skuSnapshot}</td>
                <td className="py-2.5 text-right">{item.quantity}</td>
                <td className="py-2.5 text-right">
                  {sym}
                  {item.unitPrice}
                </td>
                <td className="py-2.5 pr-2 text-right font-medium">
                  {sym}
                  {item.lineTotal}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 ml-auto max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-zinc-600">Subtotal</span>
            <span>
              {sym}
              {order.subtotalAmount}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Shipping Fee</span>
            <span>
              {sym}
              {order.shippingFee}
            </span>
          </div>
          {Number(order.walletCreditUsed) > 0 ? (
            <div className="flex justify-between text-emerald-700">
              <span>Store Credit Used</span>
              <span>
                -{sym}
                {order.walletCreditUsed}
              </span>
            </div>
          ) : null}
          {Number(order.coinDiscountAmount) > 0 ? (
            <div className="flex justify-between text-amber-700">
              <span>Loyalty Coins ({order.coinsRedeemed})</span>
              <span>
                -{sym}
                {order.coinDiscountAmount}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold text-zinc-950">
            <span>Grand Total</span>
            <span>
              {sym}
              {order.totalAmount}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
