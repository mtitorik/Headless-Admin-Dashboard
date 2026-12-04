import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { brandUpdateSchema } from "@/modules/catalog/catalog.schemas";
import { deleteBrand, updateBrand } from "@/modules/catalog/catalog.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "brands", action: "update" });
    const { id } = await context.params;
    const body = brandUpdateSchema.parse(await req.json());
    const updated = await updateBrand(id, body, {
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
    const admin = await requireAdminApi(req, { resource: "brands", action: "delete" });
    const { id } = await context.params;
    const deleted = await deleteBrand(id, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
