import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  adminAdjustWallet,
  listAdminWallets,
} from "@/modules/wallet/wallet.service";

const adjustSchema = z.object({
  phone: z.string().min(8).max(32),
  currencyType: z.enum(["credit", "coin"]),
  deltaAmount: z.number().refine((n) => n !== 0, "Delta cannot be zero"),
  note: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "wallets", action: "read" });
    return ok(await listAdminWallets());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "wallets",
      action: "adjust",
    });
    const body = adjustSchema.parse(await req.json());
    const result = await adminAdjustWallet(body, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
