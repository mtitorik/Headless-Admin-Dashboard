import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { listAdminReviews } from "@/modules/catalog/catalog.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "reviews", action: "read" });
    return ok(await listAdminReviews());
  } catch (err) {
    return handleApiError(err);
  }
}
