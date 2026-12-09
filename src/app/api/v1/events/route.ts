import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, getClientIp, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getOptionalCustomerFromRequest } from "@/lib/customer-auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  analyticsEventInputSchema,
  ingestAnalyticsEvents,
} from "@/modules/analytics/analytics.service";

const payloadSchema = z.union([
  analyticsEventInputSchema.transform((e) => [e]),
  z.object({ events: z.array(analyticsEventInputSchema).min(1).max(50) }).transform((o) => o.events),
]);

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    enforceRateLimit({ key: `events:ip:${getClientIp(req)}`, limit: 120, windowMs: 60 * 1000 });
    const events = payloadSchema.parse(await req.json());
    const customer = getOptionalCustomerFromRequest(req);

    const summary = await ingestAnalyticsEvents({
      events,
      customerId: customer?.sub ?? null,
      userAgent: req.headers.get("user-agent"),
      acceptLanguage: req.headers.get("accept-language"),
    });

    return ok(summary, 202, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
