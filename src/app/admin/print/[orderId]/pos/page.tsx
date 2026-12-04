import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { getOrderDetailById } from "@/modules/orders/orders.service";
import { PrintToolbar } from "@/components/admin/print-toolbar";

export default async function PosThermalReceiptPage({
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
    <div className="min-h-screen bg-zinc-100 p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-[80mm] bg-white p-3 font-mono text-[11px] leading-tight text-black shadow-sm print:w-[80mm] print:shadow-none">
        <PrintToolbar label="Print 80mm Receipt" />

        <div className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-sm font-bold uppercase">{settings.storeName}</p>
          <p>Order: {order.orderNumber}</p>
          <p>{order.createdAt.toLocaleString()}</p>
        </div>

        <div className="border-b border-dashed border-black py-2">
          <p>Customer: {order.customerName}</p>
          <p>Phone: {order.customerPhone}</p>
          <p>Addr: {order.shippingAddressJson.addressLine}</p>
        </div>

        <div className="border-b border-dashed border-black py-2 space-y-1">
          {order.items.map((item) => (
            <div key={item.id}>
              <p className="font-semibold">
                {item.productTitleSnapshot} ({item.variantLabelSnapshot})
              </p>
              <div className="flex justify-between">
                <span>
                  {item.quantity} x {sym}
                  {item.unitPrice}
                </span>
                <span>
                  {sym}
                  {item.lineTotal}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="border-b border-dashed border-black py-2 space-y-0.5">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>
              {sym}
              {order.subtotalAmount}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Shipping</span>
            <span>
              {sym}
              {order.shippingFee}
            </span>
          </div>
          {Number(order.walletCreditUsed) > 0 ? (
            <div className="flex justify-between">
              <span>Store Credit</span>
              <span>
                -{sym}
                {order.walletCreditUsed}
              </span>
            </div>
          ) : null}
          {Number(order.coinDiscountAmount) > 0 ? (
            <div className="flex justify-between">
              <span>Coins ({order.coinsRedeemed})</span>
              <span>
                -{sym}
                {order.coinDiscountAmount}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between pt-1 text-xs font-bold">
            <span>TOTAL ({order.paymentMethod.toUpperCase()})</span>
            <span>
              {sym}
              {order.totalAmount}
            </span>
          </div>
        </div>

        <p className="pt-2 text-center text-[10px]">
          Thank you for shopping with {settings.storeName}!
        </p>
      </div>
    </div>
  );
}
