import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { productUpdateSchema } from "@/modules/catalog/catalog.schemas";
import {
  deleteProduct,
  getAdminProductDetail,
  updateProduct,
} from "@/modules/catalog/catalog.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi(req, { resource: "products", action: "read" });
    const { id } = await context.params;
    return ok(await getAdminProductDetail(id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "update",
    });
    const { id } = await context.params;
    const body = productUpdateSchema.parse(await req.json());
    const updated = await updateProduct(id, body, {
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
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "delete",
    });
    const { id } = await context.params;
    const deleted = await deleteProduct(id, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(deleted);
  } catch (err) {
    return handleApiError(err);
  }
}
