import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, getClientIp, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requestCustomerOtp } from "@/modules/auth/customer-auth.service";

const schema = z.object({
  phone: z.string().min(8).max(32),
  purpose: z.enum(["login", "wallet_redeem"]).default("login"),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const ip = getClientIp(req);
    enforceRateLimit({
      key: `otp-req:ip:${ip}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    const body = schema.parse(await req.json());
    enforceRateLimit({
      key: `otp-req:phone:${body.phone.trim()}`,
      limit: 4,
      windowMs: 10 * 60 * 1000,
      message: "Too many OTP requests for this phone. Please wait 10 minutes.",
    });
    const result = await requestCustomerOtp(body);
    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
