import { type NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  clearAdminAuthCookies,
  requireAdminApi,
} from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { logoutStaff } from "@/modules/auth/staff-auth.service";

export async function POST(req: NextRequest) {
  try {
    await requireAdminApi(req);
    const rawToken = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    await logoutStaff(rawToken, getClientIp(req));
    const res = ok({ loggedOut: true });
    clearAdminAuthCookies(res);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
