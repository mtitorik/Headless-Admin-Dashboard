import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { getEnv } from "./env";
import { AppError } from "./api-response";

export function safeSecretEquals(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function buildCorsHeaders(req: NextRequest): HeadersInit {
  const env = getEnv();
  const allowed = env.STOREFRONT_ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const origin = req.headers.get("origin");
  const isExplicitMatch = Boolean(origin && allowed.includes(origin));
  const allowsWildcard = allowed.includes("*");

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-API-Key, X-Session-Token",
    Vary: "Origin",
  };

  if (isExplicitMatch && origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  } else if (allowsWildcard || allowed.length === 0) {
    headers["Access-Control-Allow-Origin"] = "*";
  } else if (allowed[0]) {
    headers["Access-Control-Allow-Origin"] = allowed[0];
  }

  return headers;
}

export function requirePublishableApiKey(req: NextRequest): void {
  const env = getEnv();
  const key =
    req.headers.get("x-api-key") ??
    req.nextUrl.searchParams.get("api_key");
  if (!safeSecretEquals(key, env.STOREFRONT_API_KEY)) {
    throw new AppError("Invalid or missing Publishable API Key", 401, "UNAUTHORIZED_API_KEY");
  }
}

export function requireCronSecret(req: NextRequest): void {
  const env = getEnv();
  const authHeader = req.headers.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const headerSecret = req.headers.get("x-cron-secret") ?? bearer;
  if (!safeSecretEquals(headerSecret, env.CRON_SECRET)) {
    throw new AppError("Unauthorized cron invocation", 401, "UNAUTHORIZED_CRON");
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}
