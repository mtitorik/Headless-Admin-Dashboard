import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, safeSecretEquals } from "@/lib/api-auth";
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

function verifyWebhookAuth(req: NextRequest, rawBody: string, secret: string): boolean {
  const sig = req.headers.get("x-webhook-signature")?.trim();
  if (sig) {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");
    return safeSecretEquals(sig.replace(/^sha256=/, ""), expected);
  }
  const headerSecret = req.headers.get("x-webhook-secret");
  return safeSecretEquals(headerSecret, secret);
}

export async function POST(req: NextRequest) {
  try {
    const env = getEnv();
    const rawText = await req.text();
    if (!verifyWebhookAuth(req, rawText, env.COURIER_WEBHOOK_SECRET)) {
      throw new AppError(
        "Invalid courier webhook signature",
        401,
        "INVALID_WEBHOOK_SECRET"
      );
    }

    const raw = JSON.parse(rawText) as Record<string, unknown>;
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
