import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, getClientIp, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  recordPagePerformance,
  vitalsInputSchema,
} from "@/modules/health/health.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    enforceRateLimit({ key: `telemetry-vitals:ip:${getClientIp(req)}`, limit: 40, windowMs: 60 * 1000 });
    const body = vitalsInputSchema.parse(await req.json());
    await recordPagePerformance({
      ...body,
      userAgent: req.headers.get("user-agent"),
    });
    return ok({ recorded: true }, 202, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
