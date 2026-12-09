import { cache } from "react";
import { cookies } from "next/headers";
import { type NextRequest, type NextResponse } from "next/server";
import { safeSecretEquals } from "@/lib/api-auth";
import { AppError } from "@/lib/api-response";
import {
  getStaffSession,
  hasPermission,
  type AuthenticatedAdmin,
} from "@/modules/auth/staff-auth.service";

export const ADMIN_SESSION_COOKIE = "admin_session";
export const ADMIN_CSRF_COOKIE = "admin_csrf";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function setAdminAuthCookies(
  res: NextResponse,
  rawSessionToken: string,
  csrfToken: string,
  expiresAt: Date
): void {
  const isProd = process.env.NODE_ENV === "production";

  res.cookies.set(ADMIN_SESSION_COOKIE, rawSessionToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  // Readable by admin browser JS so it can send X-CSRF-Token header
  res.cookies.set(ADMIN_CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearAdminAuthCookies(res: NextResponse): void {
  res.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  res.cookies.set(ADMIN_CSRF_COOKIE, "", {
    httpOnly: false,
    path: "/",
    maxAge: 0,
  });
}

export const getCurrentAdmin = cache(
  async (): Promise<AuthenticatedAdmin | null> => {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
    return getStaffSession(token);
  }
);

export async function requireAdminApi(
  req: NextRequest,
  options?: {
    resource?: string;
    action?: string;
    skipCsrf?: boolean;
  }
): Promise<AuthenticatedAdmin> {
  const rawToken = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const session = await getStaffSession(rawToken);
  if (!session) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }

  if (!options?.skipCsrf && MUTATING_METHODS.has(req.method.toUpperCase())) {
    const csrfHeader = req.headers.get("x-csrf-token");
    if (!safeSecretEquals(csrfHeader, session.csrfToken)) {
      throw new AppError("Invalid or missing CSRF token", 403, "CSRF_MISMATCH");
    }
  }

  if (options?.resource && options?.action) {
    if (!hasPermission(session.user.permissions, options.resource, options.action)) {
      throw new AppError(
        `Forbidden: missing permission ${options.resource}:${options.action}`,
        403,
        "FORBIDDEN"
      );
    }
  }

  return session;
}
