import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  reserveCheckoutSchema,
  reserveCheckoutStock,
} from "@/modules/checkout/checkout.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = reserveCheckoutSchema.parse(await req.json());
    const result = await reserveCheckoutStock(body);
    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
