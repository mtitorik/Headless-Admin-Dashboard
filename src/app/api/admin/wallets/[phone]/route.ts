import { count, eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import { customers, orders } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { normalizePhone } from "@/lib/phone";
import { getWalletSummaryByPhone } from "@/modules/wallet/wallet.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ phone: string }> }
) {
  try {
    await requireAdminApi(req, { resource: "wallets", action: "read" });
    const { phone } = await context.params;
    const normalized = normalizePhone(decodeURIComponent(phone));

    const [summary, customerRows, orderCountRows] = await Promise.all([
      getWalletSummaryByPhone(normalized),
      db
        .select({
          id: customers.id,
          name: customers.name,
          email: customers.email,
          riskFlag: customers.riskFlag,
          isVerified: customers.isVerified,
        })
        .from(customers)
        .where(eq(customers.phone, normalized))
        .limit(1),
      db
        .select({ value: count() })
        .from(orders)
        .where(eq(orders.customerPhone, normalized)),
    ]);

    return ok({
      ...summary,
      customer: customerRows[0] ?? null,
      lifetimeOrderCount: orderCountRows[0]?.value ?? 0,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
