import { asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  categories,
  collections,
  coupons,
  offers,
  productCollections,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { slugify, toNumericString } from "@/lib/utils";

export interface MarketingAuditCtx {
  staffUserId: string;
  ipAddress?: string;
}

const nullableDate = z
  .string()
  .nullable()
  .optional()
  .transform((v) => {
    if (!v || !v.trim()) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  });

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

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === "23505" || e.cause?.code === "23505";
}

// ---------- Collections ----------

export const collectionCreateSchema = z.object({
  name: z.string().min(1, "Collection name is required").max(120),
  slug: z.string().max(160).optional(),
  description: z.string().max(500).nullable().optional(),
  badgeColor: z
    .enum(["zinc", "emerald", "sky", "amber", "rose", "indigo"])
    .default("zinc"),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const collectionUpdateSchema = collectionCreateSchema.partial();

export async function listCollections() {
  const [rows, counts] = await Promise.all([
    db
      .select()
      .from(collections)
      .orderBy(asc(collections.sortOrder), asc(collections.name)),
    db
      .select({
        collectionId: productCollections.collectionId,
        count: sql<number>`count(*)::int`,
      })
      .from(productCollections)
      .groupBy(productCollections.collectionId),
  ]);

  const countMap = new Map(counts.map((c) => [c.collectionId, Number(c.count)]));
  return rows.map((r) => ({
    ...r,
    productCount: countMap.get(r.id) ?? 0,
  }));
}

export async function createCollection(
  input: z.infer<typeof collectionCreateSchema>,
  ctx: MarketingAuditCtx
) {
  const slug = slugify(input.slug || input.name);
  if (!slug) throw new AppError("Invalid collection slug", 400, "INVALID_SLUG");

  try {
    return await withTransaction(async (tx) => {
      const [created] = await tx
        .insert(collections)
        .values({
          name: input.name.trim(),
          slug,
          description: input.description?.trim() || null,
          badgeColor: input.badgeColor,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
        })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "COLLECTION_CREATED",
        entityType: "collection",
        entityId: created!.id,
        afterJson: created as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return created!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError("A collection with this name/slug already exists.", 409, "DUPLICATE_ENTRY");
    }
    throw err;
  }
}

export async function updateCollection(
  id: string,
  input: z.infer<typeof collectionUpdateSchema>,
  ctx: MarketingAuditCtx
) {
  try {
    return await withTransaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(collections)
        .where(eq(collections.id, id))
        .limit(1);
      if (!before) throw new AppError("Collection not found", 404, "NOT_FOUND");

      const nextSlug = input.slug
        ? slugify(input.slug)
        : input.name
          ? slugify(input.name)
          : before.slug;

      const [after] = await tx
        .update(collections)
        .set({
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          slug: nextSlug || before.slug,
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.badgeColor !== undefined ? { badgeColor: input.badgeColor } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(collections.id, id))
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "COLLECTION_UPDATED",
        entityType: "collection",
        entityId: id,
        beforeJson: before as unknown as Record<string, unknown>,
        afterJson: after as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return after!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError("A collection with this slug already exists.", 409, "DUPLICATE_ENTRY");
    }
    throw err;
  }
}

export async function deleteCollection(id: string, ctx: MarketingAuditCtx) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(collections)
      .where(eq(collections.id, id))
      .returning();
    if (!deleted) throw new AppError("Collection not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "COLLECTION_DELETED",
      entityType: "collection",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Offers ----------

export const offerCreateSchema = z.object({
  title: z.string().min(1, "Offer title is required").max(180),
  slug: z.string().max(200).optional(),
  offerType: z
    .enum(["flash_sale", "bundle", "category_discount", "bogo"])
    .default("flash_sale"),
  discountType: z.enum(["percentage", "fixed"]).default("percentage"),
  discountValue: numericString,
  badgeText: z.string().max(80).nullable().optional(),
  targetCategoryId: z.string().uuid().nullable().optional(),
  targetCollectionId: z.string().uuid().nullable().optional(),
  startsAt: nullableDate,
  endsAt: nullableDate,
  isActive: z.boolean().default(true),
});

export const offerUpdateSchema = offerCreateSchema.partial();

export async function listOffers() {
  const [rows, allCats, allCols] = await Promise.all([
    db.select().from(offers).orderBy(desc(offers.createdAt)),
    db.select({ id: categories.id, name: categories.name }).from(categories),
    db.select({ id: collections.id, name: collections.name }).from(collections),
  ]);

  const catMap = new Map(allCats.map((c) => [c.id, c.name]));
  const colMap = new Map(allCols.map((c) => [c.id, c.name]));

  return rows.map((r) => ({
    ...r,
    targetCategoryName: r.targetCategoryId
      ? (catMap.get(r.targetCategoryId) ?? null)
      : null,
    targetCollectionName: r.targetCollectionId
      ? (colMap.get(r.targetCollectionId) ?? null)
      : null,
  }));
}

export async function createOffer(
  input: z.infer<typeof offerCreateSchema>,
  ctx: MarketingAuditCtx
) {
  const slug = slugify(input.slug || input.title);
  if (!slug) throw new AppError("Invalid offer slug", 400, "INVALID_SLUG");

  try {
    return await withTransaction(async (tx) => {
      const [created] = await tx
        .insert(offers)
        .values({
          title: input.title.trim(),
          slug,
          offerType: input.offerType,
          discountType: input.discountType,
          discountValue: input.discountValue,
          badgeText: input.badgeText?.trim() || null,
          targetCategoryId: input.targetCategoryId || null,
          targetCollectionId: input.targetCollectionId || null,
          startsAt: input.startsAt ?? null,
          endsAt: input.endsAt ?? null,
          isActive: input.isActive,
        })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "OFFER_CREATED",
        entityType: "offer",
        entityId: created!.id,
        afterJson: created as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return created!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError("An offer with this title/slug already exists.", 409, "DUPLICATE_ENTRY");
    }
    throw err;
  }
}

export async function updateOffer(
  id: string,
  input: z.infer<typeof offerUpdateSchema>,
  ctx: MarketingAuditCtx
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(offers)
      .where(eq(offers.id, id))
      .limit(1);
    if (!before) throw new AppError("Offer not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(offers)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.offerType !== undefined ? { offerType: input.offerType } : {}),
        ...(input.discountType !== undefined ? { discountType: input.discountType } : {}),
        ...(input.discountValue !== undefined ? { discountValue: input.discountValue } : {}),
        ...(input.badgeText !== undefined ? { badgeText: input.badgeText?.trim() || null } : {}),
        ...(input.targetCategoryId !== undefined
          ? { targetCategoryId: input.targetCategoryId || null }
          : {}),
        ...(input.targetCollectionId !== undefined
          ? { targetCollectionId: input.targetCollectionId || null }
          : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
        ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(offers.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "OFFER_UPDATED",
      entityType: "offer",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });

    return after!;
  });
}

export async function deleteOffer(id: string, ctx: MarketingAuditCtx) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(offers)
      .where(eq(offers.id, id))
      .returning();
    if (!deleted) throw new AppError("Offer not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "OFFER_DELETED",
      entityType: "offer",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Coupons ----------

export const couponCreateSchema = z.object({
  code: z
    .string()
    .min(2, "Coupon code must be at least 2 characters")
    .max(60)
    .transform((v) => v.trim().toUpperCase().replace(/\s+/g, "")),
  description: z.string().max(400).nullable().optional(),
  discountType: z.enum(["percentage", "fixed"]).default("percentage"),
  discountValue: numericString,
  minOrderAmount: numericString.default("0.00"),
  maxDiscountAmount: nullableNumericString.optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  startsAt: nullableDate,
  endsAt: nullableDate,
  isActive: z.boolean().default(true),
});

export const couponUpdateSchema = couponCreateSchema.partial();

export async function listCoupons() {
  return db.select().from(coupons).orderBy(desc(coupons.createdAt));
}

export async function createCoupon(
  input: z.infer<typeof couponCreateSchema>,
  ctx: MarketingAuditCtx
) {
  try {
    return await withTransaction(async (tx) => {
      const [created] = await tx
        .insert(coupons)
        .values({
          code: input.code,
          description: input.description?.trim() || null,
          discountType: input.discountType,
          discountValue: input.discountValue,
          minOrderAmount: input.minOrderAmount,
          maxDiscountAmount: input.maxDiscountAmount ?? null,
          usageLimit: input.usageLimit ?? null,
          startsAt: input.startsAt ?? null,
          endsAt: input.endsAt ?? null,
          isActive: input.isActive,
        })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "COUPON_CREATED",
        entityType: "coupon",
        entityId: created!.id,
        afterJson: created as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return created!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(`Coupon code "${input.code}" already exists.`, 409, "DUPLICATE_ENTRY");
    }
    throw err;
  }
}

export async function updateCoupon(
  id: string,
  input: z.infer<typeof couponUpdateSchema>,
  ctx: MarketingAuditCtx
) {
  try {
    return await withTransaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(coupons)
        .where(eq(coupons.id, id))
        .limit(1);
      if (!before) throw new AppError("Coupon not found", 404, "NOT_FOUND");

      const [after] = await tx
        .update(coupons)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.discountType !== undefined ? { discountType: input.discountType } : {}),
          ...(input.discountValue !== undefined ? { discountValue: input.discountValue } : {}),
          ...(input.minOrderAmount !== undefined ? { minOrderAmount: input.minOrderAmount } : {}),
          ...(input.maxDiscountAmount !== undefined
            ? { maxDiscountAmount: input.maxDiscountAmount }
            : {}),
          ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit } : {}),
          ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
          ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(coupons.id, id))
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "COUPON_UPDATED",
        entityType: "coupon",
        entityId: id,
        beforeJson: before as unknown as Record<string, unknown>,
        afterJson: after as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });

      return after!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError("A coupon with this code already exists.", 409, "DUPLICATE_ENTRY");
    }
    throw err;
  }
}

export async function deleteCoupon(id: string, ctx: MarketingAuditCtx) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(coupons)
      .where(eq(coupons.id, id))
      .returning();
    if (!deleted) throw new AppError("Coupon not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "COUPON_DELETED",
      entityType: "coupon",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}
