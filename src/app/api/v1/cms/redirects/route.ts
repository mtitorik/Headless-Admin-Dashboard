import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildCorsHeaders,
  requirePublishableApiKey,
} from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { resolvePublicSlugRedirect } from "@/modules/cms/cms.service";

const querySchema = z.object({
  entity_type: z.enum(["product", "category", "page"]),
  old_slug: z.string().min(1),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const parsed = querySchema.parse({
      entity_type: req.nextUrl.searchParams.get("entity_type"),
      old_slug: req.nextUrl.searchParams.get("old_slug"),
    });
    const redirect = await resolvePublicSlugRedirect(
      parsed.entity_type,
      parsed.old_slug
    );
    return ok({ redirect }, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
