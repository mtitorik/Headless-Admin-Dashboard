import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getAdminOrderFormOptions } from "@/modules/orders/orders.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "orders", action: "read" });
    return ok(await getAdminOrderFormOptions());
  } catch (err) {
    return handleApiError(err);
  }
}
