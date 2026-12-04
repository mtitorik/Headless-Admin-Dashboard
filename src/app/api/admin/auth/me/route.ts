import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    return ok({ user: admin.user });
  } catch (err) {
    return handleApiError(err);
  }
}
