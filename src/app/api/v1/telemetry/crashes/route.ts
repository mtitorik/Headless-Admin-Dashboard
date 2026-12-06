import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  crashInputSchema,
  recordCrashReport,
} from "@/modules/health/health.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = crashInputSchema.parse(await req.json());
    await recordCrashReport({
      ...body,
      userAgent: req.headers.get("user-agent"),
    });
    return ok({ reported: true }, 202, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
