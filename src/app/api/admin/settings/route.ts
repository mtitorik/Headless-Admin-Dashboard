import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { storeSettingsUpdateSchema } from "@/modules/cms/cms.schemas";
import { getStoreSettings, updateStoreSettings } from "@/modules/cms/cms.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "settings", action: "read" });
    const settings = await getStoreSettings();
    return ok(settings);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, { resource: "settings", action: "update" });
    const body = storeSettingsUpdateSchema.parse(await req.json());
    const updated = await updateStoreSettings(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
