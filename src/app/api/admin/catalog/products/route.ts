import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { productCreateSchema } from "@/modules/catalog/catalog.schemas";
import { createProduct, listAdminProducts } from "@/modules/catalog/catalog.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "products", action: "read" });
    return ok(await listAdminProducts());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "create",
    });
    const body = productCreateSchema.parse(await req.json());
    const created = await createProduct(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
