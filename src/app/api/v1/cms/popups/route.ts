import { type NextRequest } from "next/server";
import { requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { listActiveStorefrontPopups } from "@/modules/cms/cms.service";

export async function GET(req: NextRequest) {
  try {
    requirePublishableApiKey(req);
    const page = req.nextUrl.searchParams.get("page") ?? undefined;
    return ok(await listActiveStorefrontPopups(page));
  } catch (err) {
    return handleApiError(err);
  }
}
