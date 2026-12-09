import { eq, ilike, or } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { db } from "@/db";
import {
  customerWallets,
  orders,
  products,
  productVariants,
} from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { hasPermission } from "@/modules/auth/staff-auth.service";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req);
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (q.length < 2) {
      return ok({ orders: [], products: [], wallets: [] });
    }

    const pattern = `%${q}%`;
    const canReadOrders = hasPermission(admin.user.permissions, "orders", "read");
    const canReadProducts = hasPermission(admin.user.permissions, "products", "read");
    const canReadWallets = hasPermission(admin.user.permissions, "wallets", "read");

    const [matchedOrders, matchedVariants, matchedWallets] = await Promise.all([
      canReadOrders
        ? db
            .select({
              id: orders.id,
              orderNumber: orders.orderNumber,
              customerName: orders.customerName,
              customerPhone: orders.customerPhone,
              orderStatus: orders.orderStatus,
              totalAmount: orders.totalAmount,
            })
            .from(orders)
            .where(
              or(
                ilike(orders.orderNumber, pattern),
                ilike(orders.customerPhone, pattern),
                ilike(orders.customerName, pattern)
              )
            )
            .limit(6)
        : Promise.resolve([]),
      canReadProducts
        ? db
            .select({
              id: products.id,
              title: products.title,
              slug: products.slug,
              sku: productVariants.sku,
              price: productVariants.price,
            })
            .from(productVariants)
            .innerJoin(products, eq(productVariants.productId, products.id))
            .where(
              or(ilike(productVariants.sku, pattern), ilike(products.title, pattern))
            )
            .limit(6)
        : Promise.resolve([]),
      canReadWallets
        ? db
            .select({
              id: customerWallets.id,
              phone: customerWallets.phone,
              creditBalance: customerWallets.creditBalance,
              coinBalance: customerWallets.coinBalance,
            })
            .from(customerWallets)
            .where(ilike(customerWallets.phone, pattern))
            .limit(6)
        : Promise.resolve([]),
    ]);

    return ok({
      orders: matchedOrders,
      products: matchedVariants,
      wallets: matchedWallets,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
