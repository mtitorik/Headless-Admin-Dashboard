import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, safeSecretEquals } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { handlePaymentWebhook } from "@/modules/checkout/checkout.service";

const webhookSchema = z.object({
  provider: z.string().min(1).max(64).default("mock_gateway"),
  eventId: z.string().min(1).max(160),
  eventType: z.enum(["payment_succeeded", "delivery_fee_paid"]),
  orderNumber: z.string().min(1).max(40),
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
    if (!verifyWebhookAuth(req, rawText, env.PAYMENT_WEBHOOK_SECRET)) {
      throw new AppError("Invalid payment webhook signature", 401, "INVALID_WEBHOOK_SECRET");
    }

    const raw = JSON.parse(rawText) as Record<string, unknown>;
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
