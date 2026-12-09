import "../admin-theme.css";
import { Suspense } from "react";
import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getOrSetCache } from "@/lib/ttl-cache";
import { getStoreSettings } from "@/modules/cms/cms.service";
import { AdminShell } from "@/components/admin/admin-shell";

async function getSidebarLiveCounts() {
  return getOrSetCache("admin:sidebar-counts", 15_000, async () => {
    const now = new Date();
    const result = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM orders WHERE order_status IN ('pending', 'confirmed', 'pending_delivery_fee')) AS unbooked_orders,
        (SELECT COUNT(*)::int FROM return_requests WHERE status = 'requested') AS pending_returns,
        (SELECT COUNT(*)::int FROM product_reviews WHERE status = 'pending') AS pending_reviews,
        (SELECT COUNT(*)::int FROM inventory_levels WHERE available_qty <= low_stock_threshold) AS low_stock_variants,
        (SELECT COUNT(*)::int FROM stock_reservations WHERE status = 'active' AND expires_at > ${now}) AS active_stock_locks
    `);
    const row = (result.rows[0] ?? {}) as {
      unbooked_orders?: number;
      pending_returns?: number;
      pending_reviews?: number;
      low_stock_variants?: number;
      active_stock_locks?: number;
    };
    return {
      unbookedOrders: Number(row.unbooked_orders ?? 0),
      pendingReturns: Number(row.pending_returns ?? 0),
      pendingReviews: Number(row.pending_reviews ?? 0),
      lowStockVariants: Number(row.low_stock_variants ?? 0),
      activeStockLocks: Number(row.active_stock_locks ?? 0),
    };
  });
}

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentAdmin();
  if (!session) {
    redirect("/admin/login");
  }

  const [settings, liveCounts] = await Promise.all([
    getStoreSettings(),
    getSidebarLiveCounts(),
  ]);

  return (
    <Suspense fallback={null}>
      <AdminShell
        user={session.user}
        storeName={settings.storeName}
        liveCounts={liveCounts}
      >
        {children}
      </AdminShell>
    </Suspense>
  );
}
