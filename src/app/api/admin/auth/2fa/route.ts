import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  disableStaffTotp,
  enableStaffTotp,
  initiateStaffTotpSetup,
} from "@/modules/auth/staff-auth.service";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup") }),
  z.object({ action: z.literal("enable"), code: z.string().min(6).max(8) }),
  z.object({
    action: z.literal("disable"),
    password: z.string().min(1).optional(),
    code: z.string().min(6).max(8).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    const body = actionSchema.parse(await req.json());
    const ip = getClientIp(req);

    if (body.action === "setup") {
      const setup = await initiateStaffTotpSetup(admin.user.id, admin.user.email);
      return ok(setup);
    }

    if (body.action === "enable") {
      await enableStaffTotp(admin.user.id, body.code, ip, admin.sessionId);
      return ok({ totpEnabled: true });
    }

    await disableStaffTotp(
      admin.user.id,
      { password: body.password, code: body.code },
      ip,
      admin.sessionId
    );
    return ok({ totpEnabled: false });
  } catch (err) {
    return handleApiError(err);
  }
}
