import { type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { handlePaymentWebhook } from "@/modules/checkout/checkout.service";

const webhookSchema = z.object({
  provider: z.string().min(1).max(64).default("mock_gateway"),
  eventId: z.string().min(1).max(160),
  eventType: z.enum(["payment_succeeded", "delivery_fee_paid"]),
  orderNumber: z.string().min(1).max(40),
});

export async function POST(req: NextRequest) {
  try {
    const env = getEnv();
    const secret = req.headers.get("x-webhook-secret");
    if (!secret || secret !== env.PAYMENT_WEBHOOK_SECRET) {
      throw new AppError("Invalid payment webhook secret", 401, "INVALID_WEBHOOK_SECRET");
    }

    const raw = (await req.json()) as Record<string, unknown>;
    const body = webhookSchema.parse(raw);

    const result = await handlePaymentWebhook({
      provider: body.provider,
      eventId: body.eventId,
      eventType: body.eventType,
      orderNumber: body.orderNumber,
      rawPayload: raw,
      ipAddress: getClientIp(req),
    });

    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
