import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { bookOrdersToCourier } from "@/modules/courier/courier.service";

const schema = z.object({
  orderIds: z.array(z.string().uuid()).min(1),
  courierProvider: z.string().min(1).max(64).default("steadfast"),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "orders",
      action: "book_courier",
    });
    const body = schema.parse(await req.json());
    const result = await bookOrdersToCourier(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
