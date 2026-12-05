import "../admin-theme.css";
import { Suspense } from "react";
import { and, count, eq, gt, inArray, lte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  inventoryLevels,
  orders,
  productReviews,
  returnRequests,
  stockReservations,
} from "@/db/schema";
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
  const [
    settings,
    unbookedRows,
    pendingReturnRows,
    pendingReviewRows,
    lowStockRows,
    activeLockRows,
  ] = await Promise.all([
    getStoreSettings(),
    db
      .select({ value: count() })
      .from(orders)
      .where(
        inArray(orders.orderStatus, [
          "pending",
          "confirmed",
          "pending_delivery_fee",
        ])
      ),
    db
      .select({ value: count() })
      .from(returnRequests)
      .where(eq(returnRequests.status, "requested")),
    db
      .select({ value: count() })
      .from(productReviews)
      .where(eq(productReviews.status, "pending")),
    db
      .select({ value: count() })
      .from(inventoryLevels)
      .where(lte(inventoryLevels.availableQty, inventoryLevels.lowStockThreshold)),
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
    <Suspense fallback={null}>
      <AdminShell
        user={session.user}
        storeName={settings.storeName}
        liveCounts={{
          unbookedOrders: unbookedRows[0]?.value ?? 0,
          pendingReturns: pendingReturnRows[0]?.value ?? 0,
          pendingReviews: pendingReviewRows[0]?.value ?? 0,
          lowStockVariants: lowStockRows[0]?.value ?? 0,
          activeStockLocks: activeLockRows[0]?.value ?? 0,
        }}
      >
        {children}
      </AdminShell>
    </Suspense>
  );
}
