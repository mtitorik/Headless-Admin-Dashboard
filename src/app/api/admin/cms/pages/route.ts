import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { staticPageCreateSchema } from "@/modules/cms/cms.schemas";
import { createStaticPage, listStaticPages } from "@/modules/cms/cms.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "cms", action: "read" });
    return ok(await listStaticPages());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, { resource: "cms", action: "create" });
    const body = staticPageCreateSchema.parse(await req.json());
    const created = await createStaticPage(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
