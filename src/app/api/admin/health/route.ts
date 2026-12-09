import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  getSystemHealthSummary,
  pruneOldHealthLogs,
  surfaceSchema,
  updateCrashStatus,
  updateHealthSettings,
} from "@/modules/health/health.service";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("crash_status"),
    id: z.string().uuid(),
    status: z.enum(["open", "resolved", "ignored"]),
  }),
  z.object({
    action: z.literal("update_settings"),
    storefrontUrl: z.string().max(500).nullable().optional(),
    retentionDays: z.number().int().min(0).max(3650).optional(),
  }),
  z.object({
    action: z.literal("prune_logs"),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "settings", action: "read" });
    const { searchParams } = req.nextUrl;
    const rawSurface = searchParams.get("surface");
    const rawRange = searchParams.get("range");
    const includePing = searchParams.get("ping") !== "0";
    const forceFresh = searchParams.get("fresh") === "1";

    const surface =
      rawSurface === "admin" || rawSurface === "storefront"
        ? surfaceSchema.parse(rawSurface)
        : "all";
    const range = rawRange === "7d" ? "7d" : "24h";

    const summary = await getSystemHealthSummary({
      surface,
      range,
      includeStorefrontPing: includePing,
      forceFresh,
    });
    return ok(summary);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "settings", action: "update" });
    const body = patchSchema.parse(await req.json());

    if (body.action === "crash_status") {
      const updated = await updateCrashStatus(body.id, body.status);
      return ok({ crash: updated });
    }
    if (body.action === "update_settings") {
      const updated = await updateHealthSettings({
        storefrontUrl: body.storefrontUrl,
        retentionDays: body.retentionDays,
      });
      return ok({ settings: updated });
    }
    const result = await pruneOldHealthLogs();
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
