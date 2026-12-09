import { type NextRequest } from "next/server";
import {
  verifyCustomerToken,
  type CustomerTokenPayload,
} from "@/modules/auth/customer-auth.service";

export function getOptionalCustomerFromRequest(
  req: NextRequest
): CustomerTokenPayload | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  return verifyCustomerToken(token);
}

export function getGuestSessionTokenFromRequest(req: NextRequest): string | null {
  const token = req.headers.get("x-session-token")?.trim();
  return token && token.length >= 24 && token.length <= 128 ? token : null;
}
