import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getOrderReceiptById } from "@/modules/orders/orders.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi(req, { resource: "orders", action: "read" });
    const { id } = await context.params;
    const receipt = await getOrderReceiptById(id, "admin");
    return ok(receipt);
  } catch (err) {
    return handleApiError(err);
  }
}
