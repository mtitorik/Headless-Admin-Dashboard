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
    return ok(await listAdSpendLogs(90));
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
