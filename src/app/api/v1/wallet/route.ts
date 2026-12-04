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
 * Authenticated customers read their own phone wallet automatically;
 * guests can check balance by passing `?phone=...` (redemption still requires OTP).
 */
export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const customer = getOptionalCustomerFromRequest(req);
    const phone = customer?.phone ?? req.nextUrl.searchParams.get("phone");
    if (!phone) {
      throw new AppError(
        "Provide customer Authorization or ?phone= query parameter",
        400,
        "PHONE_REQUIRED"
      );
    }
    const summary = await getWalletSummaryByPhone(phone);
    return ok(summary, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
