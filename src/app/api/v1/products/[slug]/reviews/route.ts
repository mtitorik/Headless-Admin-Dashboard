import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { reviewCreateSchema } from "@/modules/catalog/catalog.schemas";
import { createPublicReview } from "@/modules/catalog/catalog.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const { slug } = await context.params;
    const body = reviewCreateSchema.parse(await req.json());
    const created = await createPublicReview(slug, body);
    return ok(created, 201, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
