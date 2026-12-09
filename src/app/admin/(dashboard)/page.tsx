import { eq } from "drizzle-orm";
import { db } from "@/db";
import { staffDashboardLayouts } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/admin-auth";
import {
  DEFAULT_DASHBOARD_LAYOUT,
  mergeDashboardLayout,
} from "@/lib/dashboard-layout";
import { OverviewClient } from "@/components/admin/overview/overview-client";

export default async function AdminCommandCenterPage() {
  const session = await getCurrentAdmin();
  let initialLayout = DEFAULT_DASHBOARD_LAYOUT;

  if (session?.user.id) {
    const [row] = await db
      .select()
      .from(staffDashboardLayouts)
      .where(eq(staffDashboardLayouts.staffUserId, session.user.id))
      .limit(1);
    initialLayout = mergeDashboardLayout(row?.layoutJson ?? null);
  }

  return <OverviewClient initialLayout={initialLayout} />;
}
