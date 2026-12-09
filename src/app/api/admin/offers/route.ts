import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  createOffer,
  listOffers,
  offerCreateSchema,
} from "@/modules/marketing/marketing.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "offers", action: "read" });
    return ok(await listOffers());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, { resource: "offers", action: "create" });
    const body = offerCreateSchema.parse(await req.json());
    return ok(
      await createOffer(body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      }),
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
