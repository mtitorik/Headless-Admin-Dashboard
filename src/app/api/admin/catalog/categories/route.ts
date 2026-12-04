import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { categoryCreateSchema } from "@/modules/catalog/catalog.schemas";
import { createCategory, listCategories } from "@/modules/catalog/catalog.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "categories", action: "read" });
    return ok(await listCategories(false));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "categories",
      action: "create",
    });
    const body = categoryCreateSchema.parse(await req.json());
    const created = await createCategory(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
