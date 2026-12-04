import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { navigationMenuUpdateSchema } from "@/modules/cms/cms.schemas";
import {
  deleteNavigationMenu,
  updateNavigationMenu,
} from "@/modules/cms/cms.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "cms", action: "update" });
    const { id } = await context.params;
    const body = navigationMenuUpdateSchema.parse(await req.json());
    const updated = await updateNavigationMenu(id, body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "cms", action: "delete" });
    const { id } = await context.params;
    const deleted = await deleteNavigationMenu(id, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
