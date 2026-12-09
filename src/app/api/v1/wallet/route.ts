import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getOptionalCustomerFromRequest } from "@/lib/customer-auth";
import { getWalletSummaryByPhone } from "@/modules/wallet/wallet.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * Returns phone-anchored Store Credit & Loyalty Coins summary.
 * Requires authenticated customer JWT; phone is derived strictly from the verified token.
 */
export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const customer = getOptionalCustomerFromRequest(req);
    if (!customer?.phone) {
      throw new AppError(
        "Customer authentication required to access wallet",
        401,
        "CUSTOMER_AUTH_REQUIRED"
      );
    }
    const summary = await getWalletSummaryByPhone(customer.phone);
    return ok(summary, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
