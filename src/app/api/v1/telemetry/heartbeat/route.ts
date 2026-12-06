import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  heartbeatInputSchema,
  recordPresenceHeartbeat,
} from "@/modules/health/health.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = heartbeatInputSchema.parse(await req.json());
    await recordPresenceHeartbeat({
      ...body,
      userAgent: req.headers.get("user-agent"),
    });
    return ok({ tracked: true }, 202, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
