import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getAnalyticsOverview } from "@/modules/analytics/analytics.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "analytics", action: "read" });
    const sp = req.nextUrl.searchParams;
    const startDate = sp.get("start_date") ?? undefined;
    const endDate = sp.get("end_date") ?? undefined;
    const forceFresh = sp.get("fresh") === "1";

    if (startDate && endDate) {
      return ok(await getAnalyticsOverview({ startDate, endDate, forceFresh }));
    }

    const daysParam = Number(sp.get("days") ?? "30");
    const days = Number.isFinite(daysParam) ? daysParam : 30;
    return ok(await getAnalyticsOverview({ days, forceFresh }));
  } catch (err) {
    return handleApiError(err);
  }
}
