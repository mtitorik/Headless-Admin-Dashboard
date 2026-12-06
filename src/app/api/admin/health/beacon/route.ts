import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  crashInputSchema,
  heartbeatInputSchema,
  recordCrashReport,
  recordPagePerformance,
  recordPresenceHeartbeat,
  vitalsInputSchema,
} from "@/modules/health/health.service";

const beaconSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("heartbeat"),
    payload: heartbeatInputSchema,
  }),
  z.object({
    kind: z.literal("vitals"),
    payload: vitalsInputSchema,
  }),
  z.object({
    kind: z.literal("crash"),
    payload: crashInputSchema,
  }),
]);

export async function POST(req: NextRequest) {
  try {
    await requireAdminApi(req);
    const data = beaconSchema.parse(await req.json());
    const userAgent = req.headers.get("user-agent");

    if (data.kind === "heartbeat") {
      await recordPresenceHeartbeat({
        ...data.payload,
        surface: "admin",
        userAgent,
      });
    } else if (data.kind === "vitals") {
      await recordPagePerformance({
        ...data.payload,
        surface: "admin",
        userAgent,
      });
    } else {
      await recordCrashReport({
        ...data.payload,
        surface: "admin",
        userAgent,
      });
    }

    return ok({ ok: true }, 202);
  } catch (err) {
    return handleApiError(err);
  }
}
