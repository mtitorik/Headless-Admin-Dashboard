import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  resolveReturnRequest,
  resolveReturnRequestSchema,
} from "@/modules/returns/returns.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "returns",
      action: "approve",
    });
    const { id } = await context.params;
    const body = resolveReturnRequestSchema.parse(await req.json());
    const result = await resolveReturnRequest(id, body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
