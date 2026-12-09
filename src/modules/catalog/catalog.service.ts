import { and, asc, desc, eq, gte, ilike, inArray, lte, or } from "drizzle-orm";
import type { z } from "zod";
import { db, withTransaction } from "@/db";
import {
  brands,
  categories,
  collections,
  inventoryLevels,
  orderItems,
  productCollections,
  productOptions,
  productReviews,
  products,
  productSpecs,
  productVariants,
  slugRedirects,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";
import type {
  brandCreateSchema,
  brandUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  productCreateSchema,
  productUpdateSchema,
  reviewCreateSchema,
} from "./catalog.schemas";

export interface CatalogAuditContext {
  staffUserId: string;
  ipAddress?: string;
}

function isPgCode(err: unknown, code: string): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === code || e.cause?.code === code;
}

function wrapCatalogDbError(err: unknown, duplicateLabel: string): never {
  if (err instanceof AppError) throw err;
  if (isPgCode(err, "23505")) {
    throw new AppError(
      `${duplicateLabel} already exists. Please use a unique name or SKU.`,
      409,
      "DUPLICATE_ENTRY"
    );
  }
  throw err;
}

// ---------- Categories ----------

export async function listCategories(onlyActive = false) {
  return db
    .select()
    .from(categories)
    .where(onlyActive ? eq(categories.isActive, true) : undefined)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function createCategory(
  input: z.infer<typeof categoryCreateSchema>,
  ctx: CatalogAuditContext
) {
  const slug = slugify(input.slug ?? input.name);
  if (!slug) throw new AppError("Invalid category slug", 400, "INVALID_SLUG");

  try {
    return await withTransaction(async (tx) => {
      const [created] = await tx
        .insert(categories)
        .values({ ...input, slug })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "CATEGORY_CREATED",
        entityType: "category",
        entityId: created!.id,
        afterJson: created as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });
      return created!;
    });
  } catch (err) {
    wrapCatalogDbError(err, "A category with this name/slug");
  }
}

export async function updateCategory(
  id: string,
  input: z.infer<typeof categoryUpdateSchema>,
  ctx: CatalogAuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);
    if (!before) throw new AppError("Category not found", 404, "NOT_FOUND");

    const nextSlug = input.slug ? slugify(input.slug) : before.slug;
    if (!nextSlug) throw new AppError("Invalid category slug", 400, "INVALID_SLUG");

    const [after] = await tx
      .update(categories)
      .set({ ...input, slug: nextSlug, updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning();

    if (nextSlug !== before.slug) {
      await tx
        .insert(slugRedirects)
        .values({
          entityType: "category",
          oldSlug: before.slug,
          newSlug: nextSlug,
          httpStatus: 301,
        })
        .onConflictDoUpdate({
          target: [slugRedirects.entityType, slugRedirects.oldSlug],
          set: { newSlug: nextSlug, httpStatus: 301 },
        });
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CATEGORY_UPDATED",
      entityType: "category",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });

    return after!;
  });
}

export async function deleteCategory(id: string, ctx: CatalogAuditContext) {
  return withTransaction(async (tx) => {
    const [childCats, assignedProducts] = await Promise.all([
      tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.parentId, id)),
      tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.categoryId, id)),
    ]);

    if (childCats.length > 0 || assignedProducts.length > 0) {
      throw new AppError(
        `Cannot delete category: ${assignedProducts.length} product(s) and ${childCats.length} sub-category(ies) are still assigned to it. Reassign or remove them first.`,
        409,
        "CATEGORY_IN_USE"
      );
    }

    const [deleted] = await tx
      .delete(categories)
      .where(eq(categories.id, id))
      .returning();
    if (!deleted) throw new AppError("Category not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CATEGORY_DELETED",
      entityType: "category",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Brands ----------

export async function listBrands(onlyActive = false) {
  return db
    .select()
    .from(brands)
    .where(onlyActive ? eq(brands.isActive, true) : undefined)
    .orderBy(asc(brands.name));
}

export async function createBrand(
  input: z.infer<typeof brandCreateSchema>,
  ctx: CatalogAuditContext
) {
  const slug = slugify(input.slug ?? input.name);
  if (!slug) throw new AppError("Invalid brand slug", 400, "INVALID_SLUG");

  try {
    return await withTransaction(async (tx) => {
      const [created] = await tx
        .insert(brands)
        .values({ ...input, slug })
        .returning();

      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: ctx.staffUserId,
        action: "BRAND_CREATED",
        entityType: "brand",
        entityId: created!.id,
        afterJson: created as unknown as Record<string, unknown>,
        ipAddress: ctx.ipAddress ?? null,
      });
      return created!;
    });
  } catch (err) {
    wrapCatalogDbError(err, "A brand with this name/slug");
  }
}

export async function updateBrand(
  id: string,
  input: z.infer<typeof brandUpdateSchema>,
  ctx: CatalogAuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(brands)
      .where(eq(brands.id, id))
      .limit(1);
    if (!before) throw new AppError("Brand not found", 404, "NOT_FOUND");

    const nextSlug = input.slug ? slugify(input.slug) : before.slug;
    const [after] = await tx
      .update(brands)
      .set({ ...input, slug: nextSlug, updatedAt: new Date() })
      .where(eq(brands.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "BRAND_UPDATED",
      entityType: "brand",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deleteBrand(id: string, ctx: CatalogAuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(brands)
      .where(eq(brands.id, id))
      .returning();
    if (!deleted) throw new AppError("Brand not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "BRAND_DELETED",
      entityType: "brand",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Products, Dynamic Variants & Specs ----------

export async function listAdminProducts() {
  const defaultWarehouse = await getDefaultWarehouse(db);

  const [allProducts, allVariants, allLevels, allCats, allBrands, allProdCols, allCols] =
    await Promise.all([
      db.select().from(products).orderBy(desc(products.createdAt)).limit(500),
      db.select().from(productVariants).orderBy(asc(productVariants.createdAt)),
      db
        .select()
        .from(inventoryLevels)
        .where(eq(inventoryLevels.warehouseId, defaultWarehouse.id)),
      db.select().from(categories),
      db.select().from(brands),
      db.select().from(productCollections),
      db.select().from(collections),
    ]);

  const levelMap = new Map(allLevels.map((l) => [l.variantId, l]));
  const catMap = new Map(allCats.map((c) => [c.id, c]));
  const brandMap = new Map(allBrands.map((b) => [b.id, b]));
  const colMap = new Map(allCols.map((c) => [c.id, c]));

  return allProducts.map((p) => {
    const variants = allVariants
      .filter((v) => v.productId === p.id)
      .map((v) => {
        const lvl = levelMap.get(v.id);
        return {
          ...v,
          availableQty: lvl?.availableQty ?? 0,
          reservedQty: lvl?.reservedQty ?? 0,
          lowStockThreshold: lvl?.lowStockThreshold ?? 5,
        };
      });

    const assignedCols = allProdCols
      .filter((pc) => pc.productId === p.id)
      .map((pc) => colMap.get(pc.collectionId))
      .filter((c): c is typeof collections.$inferSelect => Boolean(c));

    return {
      ...p,
      categoryName: catMap.get(p.categoryId)?.name ?? "Uncategorized",
      brandName: p.brandId ? (brandMap.get(p.brandId)?.name ?? null) : null,
      collectionIds: assignedCols.map((c) => c.id),
      collections: assignedCols.map((c) => ({
        id: c.id,
        name: c.name,
        badgeColor: c.badgeColor,
      })),
      variants,
      totalAvailableStock: variants.reduce((sum, v) => sum + v.availableQty, 0),
    };
  });
}

export async function getAdminProductDetail(id: string) {
  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  if (!product) throw new AppError("Product not found", 404, "NOT_FOUND");

  const defaultWarehouse = await getDefaultWarehouse(db);
  const [options, variants, specs, levels] = await Promise.all([
    db
      .select()
      .from(productOptions)
      .where(eq(productOptions.productId, id))
      .orderBy(asc(productOptions.sortOrder)),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, id))
      .orderBy(asc(productVariants.createdAt)),
    db
      .select()
      .from(productSpecs)
      .where(eq(productSpecs.productId, id))
      .orderBy(asc(productSpecs.sortOrder)),
    db
      .select()
      .from(inventoryLevels)
      .where(eq(inventoryLevels.warehouseId, defaultWarehouse.id)),
  ]);

  const levelMap = new Map(levels.map((l) => [l.variantId, l]));

  return {
    ...product,
    options,
    specs,
    variants: variants.map((v) => ({
      ...v,
      availableQty: levelMap.get(v.id)?.availableQty ?? 0,
      reservedQty: levelMap.get(v.id)?.reservedQty ?? 0,
      lowStockThreshold: levelMap.get(v.id)?.lowStockThreshold ?? 5,
    })),
  };
}

export async function createProduct(
  input: z.infer<typeof productCreateSchema>,
  ctx: CatalogAuditContext
) {
  const slug = slugify(input.slug ?? input.title);
  if (!slug) throw new AppError("Invalid product slug", 400, "INVALID_SLUG");

  try {
    return await withTransaction(async (tx) => {
      const defaultWarehouse = await getDefaultWarehouse(tx);

    const [created] = await tx
      .insert(products)
      .values({
        categoryId: input.categoryId,
        brandId: input.brandId ?? null,
        title: input.title,
        slug,
        descriptionHtml: input.descriptionHtml,
        basePrice: input.basePrice,
        compareAtPrice: input.compareAtPrice ?? null,
        costPrice: input.costPrice ?? null,
        isPreorder: input.isPreorder,
        isActive: input.isActive,
        isFeatured: input.isFeatured,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        ogImageUrl: input.ogImageUrl ?? null,
      })
      .returning();

    const productId = created!.id;

    if (input.options.length > 0) {
      await tx.insert(productOptions).values(
        input.options.map((opt, idx) => ({
          productId,
          name: opt.name,
          valuesJson: opt.values,
          sortOrder: opt.sortOrder ?? idx,
        }))
      );
    }

    if (input.specs.length > 0) {
      await tx.insert(productSpecs).values(
        input.specs.map((spec, idx) => ({
          productId,
          specKey: spec.specKey,
          specValue: spec.specValue,
          sortOrder: spec.sortOrder ?? idx,
        }))
      );
    }

    if (input.collectionIds && input.collectionIds.length > 0) {
      const uniqueCols = Array.from(new Set(input.collectionIds));
      await tx
        .insert(productCollections)
        .values(uniqueCols.map((collectionId) => ({ productId, collectionId })))
        .onConflictDoNothing();
    }

    // Ensure every product has at least one sellable variant
    const variantsToInsert =
      input.variants.length > 0
        ? input.variants
        : [
            {
              sku: `${slug.toUpperCase().slice(0, 24)}-DEFAULT`,
              optionValues: {},
              price: input.basePrice,
              compareAtPrice: input.compareAtPrice ?? null,
              costPrice: input.costPrice ?? "0.00",
              weightGrams: 0,
              imageUrl: input.ogImageUrl ?? null,
              isPreorder: input.isPreorder,
              isActive: true,
              initialStock: 0,
              lowStockThreshold: 5,
            },
          ];

    for (const v of variantsToInsert) {
      const [insertedVariant] = await tx
        .insert(productVariants)
        .values({
          productId,
          sku: v.sku.trim(),
          optionValuesJson: v.optionValues,
          price: v.price,
          compareAtPrice: v.compareAtPrice ?? null,
          costPrice: v.costPrice ?? input.costPrice ?? "0.00",
          weightGrams: v.weightGrams ?? 0,
          imageUrl: v.imageUrl ?? null,
          isPreorder: v.isPreorder ?? input.isPreorder,
          isActive: v.isActive ?? true,
        })
        .returning();

      await ensureInventoryLevel(
        tx,
        defaultWarehouse.id,
        insertedVariant!.id,
        v.initialStock ?? 0,
        v.lowStockThreshold ?? 5
      );
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "PRODUCT_CREATED",
      entityType: "product",
      entityId: productId,
      afterJson: {
        title: created!.title,
        slug: created!.slug,
        basePrice: created!.basePrice,
        variantCount: variantsToInsert.length,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

      return created!;
    });
  } catch (err) {
    wrapCatalogDbError(err, "A product slug or variant SKU");
  }
}

export async function updateProduct(
  id: string,
  input: z.infer<typeof productUpdateSchema>,
  ctx: CatalogAuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    if (!before) throw new AppError("Product not found", 404, "NOT_FOUND");

    const nextSlug = input.slug ? slugify(input.slug) : before.slug;
    if (!nextSlug) throw new AppError("Invalid product slug", 400, "INVALID_SLUG");

    const [after] = await tx
      .update(products)
      .set({
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        slug: nextSlug,
        ...(input.descriptionHtml !== undefined
          ? { descriptionHtml: input.descriptionHtml }
          : {}),
        ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
        ...(input.compareAtPrice !== undefined
          ? { compareAtPrice: input.compareAtPrice }
          : {}),
        ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}),
        ...(input.isPreorder !== undefined ? { isPreorder: input.isPreorder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
        ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle } : {}),
        ...(input.seoDescription !== undefined
          ? { seoDescription: input.seoDescription }
          : {}),
        ...(input.ogImageUrl !== undefined ? { ogImageUrl: input.ogImageUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (nextSlug !== before.slug) {
      await tx
        .insert(slugRedirects)
        .values({
          entityType: "product",
          oldSlug: before.slug,
          newSlug: nextSlug,
          httpStatus: 301,
        })
        .onConflictDoUpdate({
          target: [slugRedirects.entityType, slugRedirects.oldSlug],
          set: { newSlug: nextSlug, httpStatus: 301 },
        });
    }

    if (input.specs) {
      await tx.delete(productSpecs).where(eq(productSpecs.productId, id));
      if (input.specs.length > 0) {
        await tx.insert(productSpecs).values(
          input.specs.map((spec, idx) => ({
            productId: id,
            specKey: spec.specKey,
            specValue: spec.specValue,
            sortOrder: spec.sortOrder ?? idx,
          }))
        );
      }
    }

    if (input.options) {
      await tx.delete(productOptions).where(eq(productOptions.productId, id));
      if (input.options.length > 0) {
        await tx.insert(productOptions).values(
          input.options.map((opt, idx) => ({
            productId: id,
            name: opt.name,
            valuesJson: opt.values,
            sortOrder: opt.sortOrder ?? idx,
          }))
        );
      }
    }

    if (input.variants && input.variants.length > 0) {
      const defaultWarehouse = await getDefaultWarehouse(tx);
      for (const v of input.variants) {
        if (v.id) {
          await tx
            .update(productVariants)
            .set({
              sku: v.sku.trim(),
              optionValuesJson: v.optionValues,
              price: v.price,
              compareAtPrice: v.compareAtPrice ?? null,
              costPrice: v.costPrice,
              weightGrams: v.weightGrams,
              imageUrl: v.imageUrl ?? null,
              isPreorder: v.isPreorder,
              isActive: v.isActive,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, v.id));
        } else {
          const [inserted] = await tx
            .insert(productVariants)
            .values({
              productId: id,
              sku: v.sku.trim(),
              optionValuesJson: v.optionValues,
              price: v.price,
              compareAtPrice: v.compareAtPrice ?? null,
              costPrice: v.costPrice,
              weightGrams: v.weightGrams,
              imageUrl: v.imageUrl ?? null,
              isPreorder: v.isPreorder,
              isActive: v.isActive,
            })
            .returning();
          await ensureInventoryLevel(
            tx,
            defaultWarehouse.id,
            inserted!.id,
            v.initialStock ?? 0,
            v.lowStockThreshold ?? 5
          );
        }
      }
    }

    if (input.collectionIds !== undefined) {
      await tx
        .delete(productCollections)
        .where(eq(productCollections.productId, id));
      const uniqueCols = Array.from(new Set(input.collectionIds));
      if (uniqueCols.length > 0) {
        await tx
          .insert(productCollections)
          .values(uniqueCols.map((collectionId) => ({ productId: id, collectionId })))
          .onConflictDoNothing();
      }
    }

    const action =
      input.basePrice !== undefined && input.basePrice !== before.basePrice
        ? "PRICE_UPDATED"
        : "PRODUCT_UPDATED";

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action,
      entityType: "product",
      entityId: id,
      beforeJson: {
        title: before.title,
        slug: before.slug,
        basePrice: before.basePrice,
      },
      afterJson: {
        title: after!.title,
        slug: after!.slug,
        basePrice: after!.basePrice,
      },
      ipAddress: ctx.ipAddress ?? null,
    });

    return after!;
  });
}

export async function deleteProduct(id: string, ctx: CatalogAuditContext) {
  return withTransaction(async (tx) => {
    const variants = await tx
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(eq(productVariants.productId, id));

    if (variants.length > 0) {
      const referenced = await tx
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(
          inArray(
            orderItems.variantId,
            variants.map((v) => v.id)
          )
        )
        .limit(1);

      if (referenced.length > 0) {
        throw new AppError(
          "Cannot delete this product because it appears in existing orders. Edit the product and set it to Inactive instead.",
          409,
          "PRODUCT_IN_ORDERS"
        );
      }
    }

    const [deleted] = await tx
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    if (!deleted) throw new AppError("Product not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "PRODUCT_DELETED",
      entityType: "product",
      entityId: id,
      beforeJson: { title: deleted.title, slug: deleted.slug },
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Reviews ----------

export async function listAdminReviews() {
  const rows = await db
    .select({
      review: productReviews,
      productTitle: products.title,
    })
    .from(productReviews)
    .innerJoin(products, eq(productReviews.productId, products.id))
    .orderBy(desc(productReviews.createdAt))
    .limit(500);

  return rows.map((r) => ({
    ...r.review,
    productTitle: r.productTitle,
  }));
}

export async function moderateReview(
  id: string,
  status: "pending" | "approved" | "rejected",
  ctx: CatalogAuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(productReviews)
      .where(eq(productReviews.id, id))
      .limit(1);
    if (!before) throw new AppError("Review not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(productReviews)
      .set({ status })
      .where(eq(productReviews.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "REVIEW_MODERATED",
      entityType: "product_review",
      entityId: id,
      beforeJson: { status: before.status },
      afterJson: { status: after!.status },
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function createPublicReview(
  productSlug: string,
  input: z.infer<typeof reviewCreateSchema>,
  customerId?: string | null
) {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, productSlug), eq(products.isActive, true)))
    .limit(1);
  if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

  const [created] = await db
    .insert(productReviews)
    .values({
      productId: product.id,
      customerId: customerId ?? null,
      reviewerName: input.reviewerName,
      rating: input.rating,
      comment: input.comment,
      status: "pending",
    })
    .returning();

  return created!;
}

// ---------- Public Storefront Catalog Queries ----------

export async function listPublicProducts(filters: {
  categorySlug?: string;
  brandSlug?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
  inStockOnly?: boolean;
  sort?: "newest" | "price_asc" | "price_desc";
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(Math.max(1, filters.limit ?? 24), 100);
  const conditions = [eq(products.isActive, true)];

  if (filters.categorySlug) {
    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, filters.categorySlug))
      .limit(1);
    if (!cat) {
      return { items: [], pagination: { page, limit, total: 0 } };
    }
    conditions.push(eq(products.categoryId, cat.id));
  }

  if (filters.brandSlug) {
    const [brand] = await db
      .select()
      .from(brands)
      .where(eq(brands.slug, filters.brandSlug))
      .limit(1);
    if (!brand) {
      return { items: [], pagination: { page, limit, total: 0 } };
    }
    conditions.push(eq(products.brandId, brand.id));
  }

  if (filters.search) {
    const pattern = `%${filters.search.trim()}%`;
    conditions.push(
      or(ilike(products.title, pattern), ilike(products.slug, pattern))!
    );
  }

  if (filters.minPrice !== undefined) {
    conditions.push(gte(products.basePrice, filters.minPrice.toFixed(2)));
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(lte(products.basePrice, filters.maxPrice.toFixed(2)));
  }

  if (filters.featured) {
    conditions.push(eq(products.isFeatured, true));
  }

  const orderByClause =
    filters.sort === "price_asc"
      ? asc(products.basePrice)
      : filters.sort === "price_desc"
        ? desc(products.basePrice)
        : desc(products.createdAt);

  const matchedProducts = await db
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(orderByClause);

  if (matchedProducts.length === 0) {
    return { items: [], pagination: { page, limit, total: 0 } };
  }

  const defaultWarehouse = await getDefaultWarehouse(db);
  const productIds = matchedProducts.map((p) => p.id);

  const [variants, levels] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(
        and(
          inArray(productVariants.productId, productIds),
          eq(productVariants.isActive, true)
        )
      ),
    db
      .select()
      .from(inventoryLevels)
      .where(eq(inventoryLevels.warehouseId, defaultWarehouse.id)),
  ]);

  const levelMap = new Map(levels.map((l) => [l.variantId, l.availableQty]));

  let enriched = matchedProducts.map((p) => {
    const pVariants = variants
      .filter((v) => v.productId === p.id)
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        optionValues: v.optionValuesJson,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        imageUrl: v.imageUrl,
        isPreorder: v.isPreorder,
        availableQty: levelMap.get(v.id) ?? 0,
      }));

    const sellableStock = pVariants.reduce((sum, v) => sum + v.availableQty, 0);
    const inStock = sellableStock > 0 || p.isPreorder || pVariants.some((v) => v.isPreorder);

    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      basePrice: p.basePrice,
      compareAtPrice: p.compareAtPrice,
      isPreorder: p.isPreorder,
      isFeatured: p.isFeatured,
      ogImageUrl: p.ogImageUrl,
      inStock,
      sellableStock,
      variants: pVariants,
    };
  });

  if (filters.inStockOnly) {
    enriched = enriched.filter((p) => p.inStock);
  }

  const total = enriched.length;
  const start = (page - 1) * limit;
  const items = enriched.slice(start, start + limit);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPublicProductBySlug(slug: string) {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.isActive, true)))
    .limit(1);

  if (!product) {
    const [redirect] = await db
      .select()
      .from(slugRedirects)
      .where(
        and(
          eq(slugRedirects.entityType, "product"),
          eq(slugRedirects.oldSlug, slug)
        )
      )
      .limit(1);

    if (redirect) {
      return {
        type: "redirect" as const,
        redirect: {
          oldSlug: redirect.oldSlug,
          newSlug: redirect.newSlug,
          httpStatus: redirect.httpStatus,
        },
      };
    }
    return null;
  }

  const defaultWarehouse = await getDefaultWarehouse(db);

  const [options, variants, specs, reviews, levels] = await Promise.all([
    db
      .select()
      .from(productOptions)
      .where(eq(productOptions.productId, product.id))
      .orderBy(asc(productOptions.sortOrder)),
    db
      .select()
      .from(productVariants)
      .where(
        and(
          eq(productVariants.productId, product.id),
          eq(productVariants.isActive, true)
        )
      ),
    db
      .select()
      .from(productSpecs)
      .where(eq(productSpecs.productId, product.id))
      .orderBy(asc(productSpecs.sortOrder)),
    db
      .select()
      .from(productReviews)
      .where(
        and(
          eq(productReviews.productId, product.id),
          eq(productReviews.status, "approved")
        )
      )
      .orderBy(desc(productReviews.createdAt)),
    db
      .select()
      .from(inventoryLevels)
      .where(eq(inventoryLevels.warehouseId, defaultWarehouse.id)),
  ]);

  const levelMap = new Map(levels.map((l) => [l.variantId, l.availableQty]));
  const avgRating =
    reviews.length > 0
      ? Number(
          (
            reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
          ).toFixed(2)
        )
      : null;

  return {
    type: "product" as const,
    product: {
      id: product.id,
      title: product.title,
      slug: product.slug,
      descriptionHtml: product.descriptionHtml,
      basePrice: product.basePrice,
      compareAtPrice: product.compareAtPrice,
      isPreorder: product.isPreorder,
      isFeatured: product.isFeatured,
      seoTitle: product.seoTitle,
      seoDescription: product.seoDescription,
      ogImageUrl: product.ogImageUrl,
      options: options.map((o) => ({
        name: o.name,
        values: o.valuesJson,
      })),
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        optionValues: v.optionValuesJson,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        weightGrams: v.weightGrams,
        imageUrl: v.imageUrl,
        isPreorder: v.isPreorder,
        availableQty: levelMap.get(v.id) ?? 0,
      })),
      specs: specs.map((s) => ({
        key: s.specKey,
        value: s.specValue,
      })),
      reviews: {
        count: reviews.length,
        averageRating: avgRating,
        items: reviews.map((r) => ({
          id: r.id,
          reviewerName: r.reviewerName,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
        })),
      },
    },
  };
}
