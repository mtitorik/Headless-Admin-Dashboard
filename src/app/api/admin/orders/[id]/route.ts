import { eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { orders } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";

const orderQuickPatchSchema = z.object({
  orderStatus: z
    .enum([
      "pending_delivery_fee",
      "pending",
      "confirmed",
      "packed",
      "shipped",
      "delivered",
      "cancelled",
    ])
    .optional(),
  paymentStatus: z
    .enum(["unpaid", "pending_delivery_fee", "paid", "partially_refunded", "refunded"])
    .optional(),
  internalNotes: z.string().max(1000).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "orders",
      action: "update",
    });
    const { id } = await params;
    const input = orderQuickPatchSchema.parse(await req.json());

    const updated = await withTransaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);
      if (!before) throw new AppError("Order not found", 404, "NOT_FOUND");

      const [after] = await tx
        .update(orders)
        .set({
          ...(input.orderStatus !== undefined
            ? {
                orderStatus: input.orderStatus,
                ...(input.orderStatus === "delivered" && !before.deliveredAt
                  ? { deliveredAt: new Date() }
                  : {}),
              }
            : {}),
          ...(input.paymentStatus !== undefined
            ? { paymentStatus: input.paymentStatus }
            : {}),
          ...(input.internalNotes !== undefined
            ? { internalNotes: input.internalNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: admin.user.id,
        action:
          input.orderStatus !== undefined
            ? "ORDER_STATUS_UPDATED"
            : "ORDER_NOTE_UPDATED",
        entityType: "order",
        entityId: id,
        beforeJson: {
          orderStatus: before.orderStatus,
          paymentStatus: before.paymentStatus,
          internalNotes: before.internalNotes,
        },
        afterJson: {
          orderStatus: after!.orderStatus,
          paymentStatus: after!.paymentStatus,
          internalNotes: after!.internalNotes,
        },
        ipAddress: getClientIp(req) ?? null,
      });

      return after!;
    });

    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
