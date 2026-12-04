import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { listBrands } from "@/modules/catalog/catalog.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const all = await listBrands(true);
    return ok(all, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
