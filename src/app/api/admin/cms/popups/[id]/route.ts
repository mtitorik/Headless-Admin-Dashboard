import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { popupUpdateSchema } from "@/modules/cms/cms.schemas";
import { deletePopup, updatePopup } from "@/modules/cms/cms.service";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "cms",
      action: "update",
    });
    const { id } = await params;
    const body = popupUpdateSchema.parse(await req.json());
    return ok(
      await updatePopup(id, body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "cms",
      action: "delete",
    });
    const { id } = await params;
    return ok(
      await deletePopup(id, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}
