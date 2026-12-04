import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { brandCreateSchema } from "@/modules/catalog/catalog.schemas";
import { createBrand, listBrands } from "@/modules/catalog/catalog.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "brands", action: "read" });
    return ok(await listBrands(false));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, { resource: "brands", action: "create" });
    const body = brandCreateSchema.parse(await req.json());
    const created = await createBrand(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
