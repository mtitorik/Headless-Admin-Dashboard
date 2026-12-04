import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  getOrderDetailById,
  updateAdminOrder,
} from "@/modules/orders/orders.service";

const updateSchema = z.object({
  orderStatus: z
    .enum([
      "pending_delivery_fee",
      "pending",
      "confirmed",
      "packed",
      "shipped",
      "delivered",
      "pending_restock_inspection",
      "returned",
      "exchanged",
      "cancelled",
    ])
    .optional(),
  paymentStatus: z
    .enum([
      "unpaid",
      "pending_delivery_fee",
      "paid",
      "partially_refunded",
      "refunded",
    ])
    .optional(),
  actualDeliveryCost: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminApi(req, { resource: "orders", action: "read" });
    const { id } = await context.params;
    return ok(await getOrderDetailById(id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "orders",
      action: "update",
    });
    const { id } = await context.params;
    const body = updateSchema.parse(await req.json());
    const updated = await updateAdminOrder(id, body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
