import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { deleteSlugRedirect } from "@/modules/cms/cms.service";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "cms", action: "delete" });
    const { id } = await context.params;
    const deleted = await deleteSlugRedirect(id, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
