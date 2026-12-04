import { type NextRequest, NextResponse } from "next/server";
import {
  buildCorsHeaders,
  requirePublishableApiKey,
} from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getPublicCmsBundle } from "@/modules/cms/cms.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const bundle = await getPublicCmsBundle();
    return ok(bundle, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
