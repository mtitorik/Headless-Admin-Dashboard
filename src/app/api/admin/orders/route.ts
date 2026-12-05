import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  adminCreateOrderSchema,
  createAdminManualOrder,
  listAdminOrders,
} from "@/modules/orders/orders.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "orders", action: "read" });
    const status = req.nextUrl.searchParams.get("status") ?? undefined;
    return ok(await listAdminOrders(status));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "orders",
      action: "create",
    });
    const body = adminCreateOrderSchema.parse(await req.json());
    const created = await createAdminManualOrder(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
