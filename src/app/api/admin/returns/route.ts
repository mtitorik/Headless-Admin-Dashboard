import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  createReturnRequest,
  createReturnRequestSchema,
  listAdminReturnRequests,
} from "@/modules/returns/returns.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "returns", action: "read" });
    return ok(await listAdminReturnRequests());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "returns",
      action: "create",
    });
    const body = createReturnRequestSchema.parse(await req.json());
    const created = await createReturnRequest(body, {
      initiatedBy: "admin",
      actorId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
