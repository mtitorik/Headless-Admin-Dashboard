import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { calculateShippingFee } from "@/modules/checkout/shipping.service";

const schema = z.object({
  zoneId: z.string().uuid(),
  subtotalAmount: z.number().min(0),
  totalWeightGrams: z.number().int().min(0).default(0),
  rateId: z.string().uuid().optional(),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = schema.parse(await req.json());
    return ok(await calculateShippingFee(body), 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
