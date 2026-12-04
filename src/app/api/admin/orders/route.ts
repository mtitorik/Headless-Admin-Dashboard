import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { listAdminOrders } from "@/modules/orders/orders.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "orders", action: "read" });
    const status = req.nextUrl.searchParams.get("status") ?? undefined;
    return ok(await listAdminOrders(status));
  } catch (err) {
    return handleApiError(err);
  }
}
