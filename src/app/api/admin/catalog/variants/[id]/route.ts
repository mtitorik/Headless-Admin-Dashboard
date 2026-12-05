import { eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { productVariants } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { toNumericString } from "@/lib/utils";

const numericString = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === "number" ? toNumericString(v) : v.trim()))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "Must be a non-negative amount");

const variantPatchSchema = z.object({
  price: numericString.optional(),
  costPrice: numericString.optional(),
  imageUrl: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "update",
    });
    const { id } = await params;
    const input = variantPatchSchema.parse(await req.json());

    const updated = await withTransaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, id))
        .limit(1);
      if (!before) throw new AppError("Variant not found", 404, "NOT_FOUND");

      const [after] = await tx
        .update(productVariants)
        .set({
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          updatedAt: new Date(),
        })
        .where(eq(productVariants.id, id))
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: admin.user.id,
        action: "VARIANT_UPDATED",
        entityType: "product_variant",
        entityId: id,
        beforeJson: {
          price: before.price,
          costPrice: before.costPrice,
          imageUrl: before.imageUrl,
        },
        afterJson: {
          price: after!.price,
          costPrice: after!.costPrice,
          imageUrl: after!.imageUrl,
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
