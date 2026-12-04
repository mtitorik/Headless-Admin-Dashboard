import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { confirmRtoRestockInspection } from "@/modules/orders/orders.service";

const schema = z.object({
  items: z.array(
    z.object({
      orderItemId: z.string().uuid(),
      restockQty: z.number().int().min(0),
    })
  ),
  note: z.string().max(500).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "inventory",
      action: "restock",
    });
    const { id } = await context.params;
    const body = schema.parse(await req.json());
    const result = await confirmRtoRestockInspection(id, body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
