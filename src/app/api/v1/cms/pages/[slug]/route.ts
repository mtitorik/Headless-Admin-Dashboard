import { type NextRequest, NextResponse } from "next/server";
import {
  buildCorsHeaders,
  requirePublishableApiKey,
} from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getPublicStaticPageBySlug } from "@/modules/cms/cms.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const { slug } = await context.params;
    const result = await getPublicStaticPageBySlug(slug);

    if (!result) {
      throw new AppError("Page not found", 404, "PAGE_NOT_FOUND");
    }

    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
