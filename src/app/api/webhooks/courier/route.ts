import { type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { handleCourierWebhook } from "@/modules/courier/courier.service";

const webhookSchema = z.object({
  provider: z.string().min(1).max(64).default("steadfast"),
  eventId: z.string().min(1).max(160),
  trackingCode: z.string().min(1).max(128),
  status: z.enum(["in_transit", "delivered", "returned", "rto", "cancelled"]),
  actualDeliveryCost: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const env = getEnv();
    const secret = req.headers.get("x-webhook-secret");
    if (!secret || secret !== env.COURIER_WEBHOOK_SECRET) {
      throw new AppError(
        "Invalid courier webhook secret",
        401,
        "INVALID_WEBHOOK_SECRET"
      );
    }

    const raw = (await req.json()) as Record<string, unknown>;
    const body = webhookSchema.parse(raw);

    const result = await handleCourierWebhook({
      provider: body.provider,
      eventId: body.eventId,
      trackingCode: body.trackingCode,
      status: body.status,
      actualDeliveryCost: body.actualDeliveryCost,
      rawPayload: raw,
      ipAddress: getClientIp(req),
    });

    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
