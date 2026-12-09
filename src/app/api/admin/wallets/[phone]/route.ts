import { count, desc, eq } from "drizzle-orm";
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

    const [summary, customerRows, orderCountRows, customerOrderRows] =
      await Promise.all([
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
        db
          .select({
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerName: orders.customerName,
            shippingAddressJson: orders.shippingAddressJson,
            totalAmount: orders.totalAmount,
            paymentMethod: orders.paymentMethod,
            paymentStatus: orders.paymentStatus,
            orderStatus: orders.orderStatus,
            createdAt: orders.createdAt,
          })
          .from(orders)
          .where(eq(orders.customerPhone, normalized))
          .orderBy(desc(orders.createdAt))
          .limit(100),
      ]);

    const latestOrder = customerOrderRows[0];
    const addr = latestOrder?.shippingAddressJson;
    const latestAddress = addr
      ? [addr.addressLine, addr.area, addr.city].filter(Boolean).join(", ")
      : null;

    return ok({
      ...summary,
      customer: customerRows[0] ?? null,
      fallbackName: latestOrder?.customerName ?? null,
      latestAddress: latestAddress || null,
      lifetimeOrderCount: orderCountRows[0]?.value ?? 0,
      orders: customerOrderRows.map((o) => {
        const oa = o.shippingAddressJson;
        const formattedAddr = oa
          ? [oa.addressLine, oa.area, oa.city].filter(Boolean).join(", ")
          : "";
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          totalAmount: o.totalAmount,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          orderStatus: o.orderStatus,
          address: formattedAddr || null,
          createdAt: o.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
