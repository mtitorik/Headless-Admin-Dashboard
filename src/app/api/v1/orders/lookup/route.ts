import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getCustomerOrderReceipt } from "@/modules/orders/orders.service";

const querySchema = z.object({
  order_number: z.string().min(3).max(40),
  phone: z.string().min(8).max(32),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * Customer / Guest order status receipt lookup.
 * Strictly returns `mode="customer"` payload (never exposes cost_price_snapshot).
 */
export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const parsed = querySchema.parse({
      order_number: req.nextUrl.searchParams.get("order_number"),
      phone: req.nextUrl.searchParams.get("phone"),
    });
    const receipt = await getCustomerOrderReceipt(
      parsed.order_number,
      parsed.phone
    );
    return ok(receipt, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
