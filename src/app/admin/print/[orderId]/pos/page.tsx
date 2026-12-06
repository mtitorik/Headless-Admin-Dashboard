import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { getOrderReceiptById } from "@/modules/orders/orders.service";
import { PosThermalSheet } from "@/components/admin/pos-thermal-sheet";

export default async function PosThermalReceiptPage({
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
        storeAddress?: string;
        websiteUrl?: string;
        taxId?: string;
      };
    } | null
  )?.contact;

  return (
    <PosThermalSheet
      orderId={orderId}
      data={receiptData}
      returnWindowDays={settings.returnWindowDays}
      storeContact={contact}
    />
  );
}
