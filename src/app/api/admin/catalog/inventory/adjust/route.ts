import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { stockAdjustmentSchema } from "@/modules/catalog/catalog.schemas";
import { adjustVariantStock } from "@/modules/inventory/inventory.service";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "inventory",
      action: "adjust",
    });
    const body = stockAdjustmentSchema.parse(await req.json());
    const updated = await adjustVariantStock(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
