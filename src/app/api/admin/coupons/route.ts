import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  couponCreateSchema,
  createCoupon,
  listCoupons,
} from "@/modules/marketing/marketing.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "coupons", action: "read" });
    return ok(await listCoupons());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, { resource: "coupons", action: "create" });
    const body = couponCreateSchema.parse(await req.json());
    return ok(
      await createCoupon(body, {
        staffUserId: admin.user.id,
        ipAddress: getClientIp(req),
      }),
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
