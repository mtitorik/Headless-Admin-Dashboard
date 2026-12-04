import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getGuestSessionTokenFromRequest } from "@/lib/customer-auth";
import { verifyCustomerOtpAndLogin } from "@/modules/auth/customer-auth.service";

const schema = z.object({
  phone: z.string().min(8).max(32),
  code: z.string().min(4).max(8),
  name: z.string().max(150).optional(),
  guestSessionToken: z.string().optional(),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = schema.parse(await req.json());
    const guestSessionToken =
      body.guestSessionToken ?? getGuestSessionTokenFromRequest(req) ?? undefined;
    const result = await verifyCustomerOtpAndLogin({
      phone: body.phone,
      code: body.code,
      name: body.name,
      guestSessionToken,
    });
    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
