import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import { orders, shippingRates, shippingZones } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { toNumericString } from "@/lib/utils";

export async function listActiveShippingZonesWithRates() {
  const [zones, rates] = await Promise.all([
    db
      .select()
      .from(shippingZones)
      .where(eq(shippingZones.isActive, true))
      .orderBy(asc(shippingZones.name)),
    db
      .select()
      .from(shippingRates)
      .where(eq(shippingRates.isActive, true))
      .orderBy(asc(shippingRates.baseFee)),
  ]);

  return zones.map((z) => ({
    ...z,
    rates: rates.filter((r) => r.zoneId === z.id),
  }));
}

export async function calculateShippingFee(params: {
  zoneId: string;
  subtotalAmount: number;
  totalWeightGrams?: number;
  rateId?: string;
}): Promise<{
  zoneId: string;
  rateId: string;
  rateName: string;
  shippingFee: string;
  isFreeShipping: boolean;
}> {
  const rates = await db
    .select()
    .from(shippingRates)
    .where(
      and(
        eq(shippingRates.zoneId, params.zoneId),
        eq(shippingRates.isActive, true),
        ...(params.rateId ? [eq(shippingRates.id, params.rateId)] : [])
      )
    )
    .orderBy(asc(shippingRates.baseFee));

  const rate = rates[0];
  if (!rate) {
    throw new AppError(
      "No active shipping rate found for selected zone",
      400,
      "SHIPPING_RATE_NOT_FOUND"
    );
  }

  const freeAbove = rate.freeAboveAmount
    ? Number.parseFloat(rate.freeAboveAmount)
    : null;

  if (freeAbove !== null && params.subtotalAmount >= freeAbove) {
    return {
      zoneId: params.zoneId,
      rateId: rate.id,
      rateName: rate.name,
      shippingFee: "0.00",
      isFreeShipping: true,
    };
  }

  const baseFee = Number.parseFloat(rate.baseFee);
  let fee = baseFee;

  if (rate.rateType === "weight_based" && rate.perKgFee) {
    const kg = Math.ceil(Math.max(0, params.totalWeightGrams ?? 0) / 1000);
    const extraKg = Math.max(0, kg - 1);
    fee = baseFee + extraKg * Number.parseFloat(rate.perKgFee);
  }

  return {
    zoneId: params.zoneId,
    rateId: rate.id,
    rateName: rate.name,
    shippingFee: toNumericString(fee),
    isFreeShipping: false,
  };
}

// ---------- Admin Shipping Zone & Rate Management ----------

const numericString = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === "number" ? toNumericString(v) : v.trim()))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "Must be a non-negative amount");

const nullableNumericString = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    return typeof v === "number" ? toNumericString(v) : v.trim();
  })
  .refine(
    (v) => v === null || /^\d+(\.\d{1,2})?$/.test(v),
    "Must be a non-negative amount"
  );

export const shippingZoneUpsertSchema = z.object({
  name: z.string().min(1, "Zone name is required").max(120),
  regions: z.array(z.string().min(1)).default([]),
  rateName: z.string().max(120).optional(),
  rateType: z.enum(["flat", "weight_based"]).default("flat"),
  baseFee: numericString,
  perKgFee: nullableNumericString.optional(),
  freeAboveAmount: nullableNumericString.optional(),
  isActive: z.boolean().default(true),
});

export const insideOutsidePairSchema = z.object({
  locationName: z.string().min(1, "Location name is required").max(80),
  insideFee: numericString,
  outsideFee: numericString,
  insideFreeAbove: nullableNumericString.optional(),
  outsideFreeAbove: nullableNumericString.optional(),
  insideRegions: z.array(z.string().min(1)).default([]),
});

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === "23505" || e.cause?.code === "23505";
}

export async function listAllShippingZonesWithRates() {
  const [zones, rates] = await Promise.all([
    db.select().from(shippingZones).orderBy(asc(shippingZones.name)),
    db.select().from(shippingRates).orderBy(asc(shippingRates.baseFee)),
  ]);

  return zones.map((z) => ({
    ...z,
    rates: rates.filter((r) => r.zoneId === z.id),
  }));
}

export async function createShippingZoneWithRate(
  input: z.infer<typeof shippingZoneUpsertSchema>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  try {
    return await withTransaction(async (tx) => {
      const [zone] = await tx
        .insert(shippingZones)
        .values({
          name: input.name.trim(),
          regionsJson: input.regions,
          isActive: input.isActive,
        })
        .returning();

      const [rate] = await tx
        .insert(shippingRates)
        .values({
          zoneId: zone!.id,
          name: input.rateName?.trim() || `Standard ${input.name.trim()}`,
          rateType: input.rateType,
          baseFee: input.baseFee,
          perKgFee: input.rateType === "weight_based" ? (input.perKgFee ?? "0.00") : null,
          freeAboveAmount: input.freeAboveAmount ?? null,
          isActive: input.isActive,
        })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "SHIPPING_ZONE_CREATED",
        entityType: "shipping_zone",
        entityId: zone!.id,
        afterJson: { zone, rate } as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return { ...zone!, rates: [rate!] };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        `Delivery zone "${input.name.trim()}" already exists.`,
        409,
        "DUPLICATE_ENTRY"
      );
    }
    throw err;
  }
}

export async function createInsideOutsidePair(
  input: z.infer<typeof insideOutsidePairSchema>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  const loc = input.locationName.trim();
  const insideName = `Inside ${loc}`;
  const outsideName = `Outside ${loc}`;
  const insideRegions =
    input.insideRegions.length > 0 ? input.insideRegions : [loc];

  try {
    return await withTransaction(async (tx) => {
      const [insideZone] = await tx
        .insert(shippingZones)
        .values({
          name: insideName,
          regionsJson: insideRegions,
          isActive: true,
        })
        .returning();

      const [insideRate] = await tx
        .insert(shippingRates)
        .values({
          zoneId: insideZone!.id,
          name: `Standard ${insideName}`,
          rateType: "flat",
          baseFee: input.insideFee,
          freeAboveAmount: input.insideFreeAbove ?? null,
          isActive: true,
        })
        .returning();

      const [outsideZone] = await tx
        .insert(shippingZones)
        .values({
          name: outsideName,
          regionsJson: [`Outside ${loc}`],
          isActive: true,
        })
        .returning();

      const [outsideRate] = await tx
        .insert(shippingRates)
        .values({
          zoneId: outsideZone!.id,
          name: `Standard ${outsideName}`,
          rateType: "flat",
          baseFee: input.outsideFee,
          freeAboveAmount: input.outsideFreeAbove ?? null,
          isActive: true,
        })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "SHIPPING_ZONE_PAIR_CREATED",
        entityType: "shipping_zone",
        entityId: insideZone!.id,
        afterJson: {
          locationName: loc,
          insideFee: input.insideFee,
          outsideFee: input.outsideFee,
        },
        ipAddress: ctx.ipAddress ?? null,
      });

      return [
        { ...insideZone!, rates: [insideRate!] },
        { ...outsideZone!, rates: [outsideRate!] },
      ];
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        `"${insideName}" or "${outsideName}" already exists. Edit it below instead.`,
        409,
        "DUPLICATE_ENTRY"
      );
    }
    throw err;
  }
}

export async function updateShippingZoneWithRate(
  zoneId: string,
  input: Partial<z.infer<typeof shippingZoneUpsertSchema>>,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  try {
    return await withTransaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(shippingZones)
        .where(eq(shippingZones.id, zoneId))
        .limit(1);
      if (!before) throw new AppError("Shipping zone not found", 404, "NOT_FOUND");

      const [after] = await tx
        .update(shippingZones)
        .set({
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.regions !== undefined ? { regionsJson: input.regions } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        })
        .where(eq(shippingZones.id, zoneId))
        .returning();

      const existingRates = await tx
        .select()
        .from(shippingRates)
        .where(eq(shippingRates.zoneId, zoneId))
        .orderBy(asc(shippingRates.baseFee));

      const primaryRate = existingRates[0];
      let updatedRate = primaryRate ?? null;

      if (primaryRate) {
        const nextRateType = input.rateType ?? primaryRate.rateType;
        const [r] = await tx
          .update(shippingRates)
          .set({
            ...(input.name !== undefined
              ? { name: input.rateName?.trim() || `Standard ${input.name.trim()}` }
              : {}),
            ...(input.rateType !== undefined ? { rateType: input.rateType } : {}),
            ...(input.baseFee !== undefined ? { baseFee: input.baseFee } : {}),
            ...(input.perKgFee !== undefined || input.rateType !== undefined
              ? {
                  perKgFee:
                    nextRateType === "weight_based"
                      ? (input.perKgFee ?? primaryRate.perKgFee ?? "0.00")
                      : null,
                }
              : {}),
            ...(input.freeAboveAmount !== undefined
              ? { freeAboveAmount: input.freeAboveAmount }
              : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          })
          .where(eq(shippingRates.id, primaryRate.id))
          .returning();
        updatedRate = r!;
      } else if (input.baseFee !== undefined) {
        const [r] = await tx
          .insert(shippingRates)
          .values({
            zoneId,
            name: `Standard ${after!.name}`,
            rateType: input.rateType ?? "flat",
            baseFee: input.baseFee,
            perKgFee:
              input.rateType === "weight_based" ? (input.perKgFee ?? "0.00") : null,
            freeAboveAmount: input.freeAboveAmount ?? null,
            isActive: after!.isActive,
          })
          .returning();
        updatedRate = r!;
      }

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "SHIPPING_ZONE_UPDATED",
        entityType: "shipping_zone",
        entityId: zoneId,
        beforeJson: before as unknown as Record<string, unknown>,
        afterJson: { zone: after, rate: updatedRate } as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return { ...after!, rates: updatedRate ? [updatedRate] : [] };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        `A delivery zone with that name already exists.`,
        409,
        "DUPLICATE_ENTRY"
      );
    }
    throw err;
  }
}

export async function deleteShippingZone(
  zoneId: string,
  ctx: { staffUserId: string; ipAddress?: string }
) {
  return withTransaction(async (tx) => {
    const [referenced] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.shippingZoneId, zoneId))
      .limit(1);

    if (referenced) {
      throw new AppError(
        "Cannot delete this delivery zone because existing orders reference it. Pause it (Inactive) instead.",
        409,
        "ZONE_IN_USE"
      );
    }

    const [deleted] = await tx
      .delete(shippingZones)
      .where(eq(shippingZones.id, zoneId))
      .returning();
    if (!deleted) throw new AppError("Shipping zone not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "SHIPPING_ZONE_DELETED",
      entityType: "shipping_zone",
      entityId: zoneId,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });

    return deleted;
  });
}
