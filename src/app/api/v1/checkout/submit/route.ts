import { type NextRequest, NextResponse } from "next/server";
import {
  buildCorsHeaders,
  getClientIp,
  requirePublishableApiKey,
} from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  getGuestSessionTokenFromRequest,
  getOptionalCustomerFromRequest,
} from "@/lib/customer-auth";
import {
  submitCheckoutOrder,
  submitCheckoutSchema,
} from "@/modules/checkout/checkout.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const ip = getClientIp(req);
    enforceRateLimit({ key: `checkout-submit:ip:${ip}`, limit: 20, windowMs: 10 * 60 * 1000 });
    const body = submitCheckoutSchema.parse(await req.json());
    const customer = getOptionalCustomerFromRequest(req);
    const result = await submitCheckoutOrder(
      body,
      {
        customerId: customer?.sub ?? null,
        customerPhone: customer?.phone ?? null,
        sessionToken: getGuestSessionTokenFromRequest(req),
      },
      getClientIp(req)
    );
    return ok(result, 201, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
