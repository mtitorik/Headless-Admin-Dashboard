import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  createInsideOutsidePair,
  createShippingZoneWithRate,
  insideOutsidePairSchema,
  listAllShippingZonesWithRates,
  shippingZoneUpsertSchema,
} from "@/modules/checkout/shipping.service";

const postBodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("pair"),
    ...insideOutsidePairSchema.shape,
  }),
  z.object({
    mode: z.literal("single"),
    ...shippingZoneUpsertSchema.shape,
  }),
]);

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "settings", action: "read" });
    return ok(await listAllShippingZonesWithRates());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "settings",
      action: "update",
    });
    const raw = await req.json();
    const ctx = {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    };

    if (raw && typeof raw === "object" && "mode" in raw) {
      const parsed = postBodySchema.parse(raw);
      if (parsed.mode === "pair") {
        return ok(await createInsideOutsidePair(parsed, ctx), 201);
      }
      return ok(await createShippingZoneWithRate(parsed, ctx), 201);
    }

    const parsed = shippingZoneUpsertSchema.parse(raw);
    return ok(await createShippingZoneWithRate(parsed, ctx), 201);
  } catch (err) {
    return handleApiError(err);
  }
}
