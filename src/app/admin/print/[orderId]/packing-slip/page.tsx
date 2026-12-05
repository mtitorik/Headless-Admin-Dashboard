import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { getOrderDetailById } from "@/modules/orders/orders.service";
import { PrintToolbar } from "@/components/admin/print-toolbar";

export default async function PackingSlipPage({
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

  return (
    <div className="min-h-screen bg-zinc-100 p-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl rounded-xl bg-white p-8 shadow-sm print:shadow-none">
        <PrintToolbar
          orderId={orderId}
          activeDoc="packing-slip"
          label="Print Packing Slip"
        />

        <div className="flex items-start justify-between border-b border-zinc-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-zinc-950">PACKING SLIP</h1>
            <p className="text-xs text-zinc-500">
              {settings.storeName} — Warehouse Fulfillment Sheet (Prices Hidden)
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="text-sm font-semibold text-zinc-950">{order.orderNumber}</p>
            <p className="text-zinc-500">{order.createdAt.toLocaleDateString()}</p>
          </div>
        </div>

        <div className="py-4 text-xs">
          <p className="font-semibold uppercase text-zinc-500">Ship To</p>
          <p className="mt-1 font-medium text-zinc-900">
            {order.shippingAddressJson.recipientName} ({order.shippingAddressJson.phone})
          </p>
          <p className="text-zinc-700">{order.shippingAddressJson.addressLine}</p>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-y border-zinc-200 bg-zinc-50 text-zinc-600">
              <th className="py-2.5 pl-2">Check</th>
              <th className="py-2.5">SKU</th>
              <th className="py-2.5">Item &amp; Variant</th>
              <th className="py-2.5 pr-2 text-right">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-2.5 pl-2">☐</td>
                <td className="py-2.5 font-mono font-semibold text-zinc-900">
                  {item.skuSnapshot}
                </td>
                <td className="py-2.5">
                  <p className="font-medium text-zinc-900">{item.productTitleSnapshot}</p>
                  <p className="text-[11px] text-zinc-500">{item.variantLabelSnapshot}</p>
                </td>
                <td className="py-2.5 pr-2 text-right text-sm font-bold">
                  {item.quantity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
