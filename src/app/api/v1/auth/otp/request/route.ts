import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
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
    const body = schema.parse(await req.json());
    const result = await requestCustomerOtp(body);
    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
