import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  deleteShippingZone,
  shippingZoneUpsertSchema,
  updateShippingZoneWithRate,
} from "@/modules/checkout/shipping.service";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "settings",
      action: "update",
    });
    const { id } = await params;
    const body = shippingZoneUpsertSchema.partial().parse(await req.json());
    return ok(
      await updateShippingZoneWithRate(id, body, {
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
    const admin = await requireAdminApi(req, {
      resource: "settings",
      action: "update",
    });
    const { id } = await params;
    return ok(
      await deleteShippingZone(id, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}
