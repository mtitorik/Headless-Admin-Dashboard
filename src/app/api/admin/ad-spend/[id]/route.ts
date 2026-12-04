import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { deleteAdSpendLog } from "@/modules/analytics/analytics.service";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "analytics",
      action: "read",
    });
    const { id } = await context.params;
    const deleted = await deleteAdSpendLog(id, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
