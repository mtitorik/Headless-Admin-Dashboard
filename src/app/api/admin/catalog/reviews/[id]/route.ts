import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { invalidateCache } from "@/lib/ttl-cache";
import { reviewModerateSchema } from "@/modules/catalog/catalog.schemas";
import { moderateReview } from "@/modules/catalog/catalog.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "reviews",
      action: "moderate",
    });
    const { id } = await context.params;
    const body = reviewModerateSchema.parse(await req.json());
    const updated = await moderateReview(id, body.status, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    invalidateCache("command-center:");
    invalidateCache("admin:sidebar-counts");
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
