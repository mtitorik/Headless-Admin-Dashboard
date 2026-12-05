import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  adSpendCreateSchema,
  createAdSpendLog,
  listAdSpendLogs,
} from "@/modules/analytics/analytics.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "analytics", action: "read" });
    const daysParam = req.nextUrl.searchParams.get("days");
    const days =
      daysParam === "all"
        ? 3650
        : Math.min(Math.max(1, Number(daysParam ?? "90") || 90), 3650);
    return ok(await listAdSpendLogs(days));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "analytics",
      action: "read",
    });
    const body = adSpendCreateSchema.parse(await req.json());
    const created = await createAdSpendLog(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
