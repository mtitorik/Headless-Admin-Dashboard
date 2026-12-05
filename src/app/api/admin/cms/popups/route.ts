import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { popupCreateSchema } from "@/modules/cms/cms.schemas";
import { createPopup, listPopups } from "@/modules/cms/cms.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "cms", action: "read" });
    return ok(await listPopups());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "cms",
      action: "create",
    });
    const body = popupCreateSchema.parse(await req.json());
    return ok(
      await createPopup(body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      }),
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
