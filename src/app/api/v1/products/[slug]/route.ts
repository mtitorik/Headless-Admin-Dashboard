import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getPublicProductBySlug } from "@/modules/catalog/catalog.service";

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
    const result = await getPublicProductBySlug(slug);
    if (!result) {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }
    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
