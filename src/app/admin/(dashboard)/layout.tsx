import "../admin-theme.css";
import { and, count, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { orders, returnRequests, stockReservations } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentAdmin();
  if (!session) {
    redirect("/admin/login");
  }

  const now = new Date();
  const [settings, unbookedRows, pendingReturnRows, activeLockRows] =
    await Promise.all([
      getStoreSettings(),
      db
        .select({ value: count() })
        .from(orders)
        .where(eq(orders.orderStatus, "confirmed")),
      db
        .select({ value: count() })
        .from(returnRequests)
        .where(eq(returnRequests.status, "requested")),
      db
        .select({ value: count() })
        .from(stockReservations)
        .where(
          and(
            eq(stockReservations.status, "active"),
            gt(stockReservations.expiresAt, now)
          )
        ),
    ]);

  return (
    <AdminShell
      user={session.user}
      storeName={settings.storeName}
      liveCounts={{
        unbookedOrders: unbookedRows[0]?.value ?? 0,
        pendingReturns: pendingReturnRows[0]?.value ?? 0,
        activeStockLocks: activeLockRows[0]?.value ?? 0,
      }}
    >
      {children}
    </AdminShell>
  );
}
