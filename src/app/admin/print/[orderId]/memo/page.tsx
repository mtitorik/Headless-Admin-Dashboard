import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { getOrderReceiptById } from "@/modules/orders/orders.service";
import { CashMemoSheet } from "@/components/admin/cash-memo-sheet";

export default async function CashMemoPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const session = await getCurrentAdmin();
  if (!session) redirect("/admin/login");

  const { orderId } = await params;
  const [receiptData, settings] = await Promise.all([
    getOrderReceiptById(orderId, "print"),
    getStoreSettings(),
  ]);

  const contact = (
    settings.notificationsConfigJson as {
      contact?: {
        supportPhone?: string;
        supportEmail?: string;
        storeAddress?: string;
        websiteUrl?: string;
        taxId?: string;
      };
    } | null
  )?.contact;

  return (
    <CashMemoSheet
      orderId={orderId}
      data={receiptData}
      currencyCode={settings.currencyCode}
      returnWindowDays={settings.returnWindowDays}
      storeContact={contact}
    />
  );
}
