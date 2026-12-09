import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  deleteOffer,
  offerUpdateSchema,
  updateOffer,
} from "@/modules/marketing/marketing.service";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "offers", action: "update" });
    const { id } = await params;
    const body = offerUpdateSchema.parse(await req.json());
    return ok(
      await updateOffer(id, body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, { resource: "offers", action: "delete" });
    const { id } = await params;
    return ok(
      await deleteOffer(id, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}
