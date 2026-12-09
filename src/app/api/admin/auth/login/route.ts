import { type NextRequest } from "next/server";
import { z } from "zod";
import { setAdminAuthCookies } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/rate-limit";
import { loginStaff } from "@/modules/auth/staff-auth.service";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    enforceRateLimit({
      key: `admin-login:ip:${ip}`,
      limit: 12,
      windowMs: 15 * 60 * 1000,
      message: "Too many login attempts. Please wait 15 minutes.",
    });

    const body = loginSchema.parse(await req.json());
    enforceRateLimit({
      key: `admin-login:email:${ip}:${body.email.toLowerCase()}`,
      limit: 6,
      windowMs: 15 * 60 * 1000,
      message: "Too many login attempts for this account. Please wait 15 minutes.",
    });

    const result = await loginStaff({
      email: body.email,
      password: body.password,
      totpCode: body.totpCode,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? undefined,
    });

    if (result.requires2fa) {
      return ok({ requires2fa: true });
    }

    const res = ok({
      requires2fa: false,
      user: result.user,
    });
    setAdminAuthCookies(
      res,
      result.rawSessionToken,
      result.csrfToken,
      result.expiresAt
    );
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
