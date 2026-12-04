import { type NextRequest } from "next/server";
import { requireCronSecret } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { runReservationExpiryAndCleanup } from "@/modules/checkout/cron.service";

export async function POST(req: NextRequest) {
  try {
    requireCronSecret(req);
    const summary = await runReservationExpiryAndCleanup();
    return ok(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
