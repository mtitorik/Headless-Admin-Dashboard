import * as XLSX from "xlsx";
import { eq } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import {
  brands,
  categories,
  inventoryLevels,
  products,
  productVariants,
} from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";
import {
  ensureInventoryLevel,
  getDefaultWarehouse,
} from "@/modules/inventory/inventory.service";
import { bulkImportRowSchema } from "./catalog.schemas";

export interface BulkImportSummary {
  totalRows: number;
  importedCount: number;
  updatedCount: number;
  errors: Array<{ row: number; message: string }>;
}

export async function importProductsFromSpreadsheet(
  buffer: Buffer,
  ctx: { staffUserId: string; ipAddress?: string }
): Promise<BulkImportSummary> {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { totalRows: 0, importedCount: 0, updatedCount: 0, errors: [] };
  }

  const sheet = workbook.Sheets[firstSheetName]!;
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  let importedCount = 0;
  let updatedCount = 0;
  const errors: Array<{ row: number; message: string }> = [];

  await withTransaction(async (tx) => {
    const defaultWarehouse = await getDefaultWarehouse(tx);
    const allCats = await tx.select().from(categories);
    const allBrands = await tx.select().from(brands);

    const catBySlug = new Map(allCats.map((c) => [c.slug, c]));
    const brandBySlug = new Map(allBrands.map((b) => [b.slug, b]));

    for (let i = 0; i < rawRows.length; i++) {
      const rowNum = i + 2; // 1-based + header row
      const parsed = bulkImportRowSchema.safeParse(rawRows[i]);
      if (!parsed.success) {
        errors.push({
          row: rowNum,
          message: parsed.error.issues
            .map((iss) => `${iss.path.join(".")}: ${iss.message}`)
            .join("; "),
        });
        continue;
      }

      const row = parsed.data;
      const catSlug = slugify(row.category_slug);
      let cat = catBySlug.get(catSlug);
      if (!cat) {
        const [newCat] = await tx
          .insert(categories)
          .values({ name: row.category_slug, slug: catSlug, isActive: true })
          .returning();
        cat = newCat!;
        catBySlug.set(catSlug, cat);
      }

      let brandId: string | null = null;
      if (row.brand_slug && row.brand_slug.trim()) {
        const bSlug = slugify(row.brand_slug);
        let brand = brandBySlug.get(bSlug);
        if (!brand) {
          const [newBrand] = await tx
            .insert(brands)
            .values({ name: row.brand_slug, slug: bSlug, isActive: true })
            .returning();
          brand = newBrand!;
          brandBySlug.set(bSlug, brand);
        }
        brandId = brand.id;
      }

      let optionValues: Record<string, string> = {};
      if (row.options_json && row.options_json.trim()) {
        try {
          const parsedOpts = JSON.parse(row.options_json) as unknown;
          if (parsedOpts && typeof parsedOpts === "object" && !Array.isArray(parsedOpts)) {
            optionValues = parsedOpts as Record<string, string>;
          }
        } catch {
          errors.push({ row: rowNum, message: "Invalid JSON in options_json column" });
          continue;
        }
      }

      const productSlug = slugify(row.slug || row.title);
      let [existingProduct] = await tx
        .select()
        .from(products)
        .where(eq(products.slug, productSlug))
        .limit(1);

      if (!existingProduct) {
        const [createdProduct] = await tx
          .insert(products)
          .values({
            categoryId: cat.id,
            brandId,
            title: row.title,
            slug: productSlug,
            descriptionHtml: row.description_html,
            basePrice: row.price,
            compareAtPrice: row.compare_at_price ?? null,
            costPrice: row.cost_price,
            isPreorder: Boolean(row.is_preorder),
            isActive: Boolean(row.is_active),
          })
          .returning();
        existingProduct = createdProduct!;
      }

      const [existingVariant] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.sku, row.sku.trim()))
        .limit(1);

      if (existingVariant) {
        await tx
          .update(productVariants)
          .set({
            price: row.price,
            compareAtPrice: row.compare_at_price ?? null,
            costPrice: row.cost_price,
            weightGrams: row.weight_grams,
            optionValuesJson: optionValues,
            isPreorder: Boolean(row.is_preorder),
            isActive: Boolean(row.is_active),
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, existingVariant.id));

        const lvl = await ensureInventoryLevel(
          tx,
          defaultWarehouse.id,
          existingVariant.id,
          row.stock
        );
        await tx
          .update(inventoryLevels)
          .set({ availableQty: row.stock, updatedAt: new Date() })
          .where(eq(inventoryLevels.id, lvl.id));

        updatedCount++;
      } else {
        const [createdVariant] = await tx
          .insert(productVariants)
          .values({
            productId: existingProduct.id,
            sku: row.sku.trim(),
            optionValuesJson: optionValues,
            price: row.price,
            compareAtPrice: row.compare_at_price ?? null,
            costPrice: row.cost_price,
            weightGrams: row.weight_grams,
            isPreorder: Boolean(row.is_preorder),
            isActive: Boolean(row.is_active),
          })
          .returning();

        await ensureInventoryLevel(
          tx,
          defaultWarehouse.id,
          createdVariant!.id,
          row.stock
        );
        importedCount++;
      }
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CATALOG_BULK_IMPORTED",
      entityType: "catalog",
      entityId: "bulk_import",
      afterJson: {
        totalRows: rawRows.length,
        importedCount,
        updatedCount,
        errorCount: errors.length,
      },
      ipAddress: ctx.ipAddress ?? null,
    });
  });

  return {
    totalRows: rawRows.length,
    importedCount,
    updatedCount,
    errors,
  };
}

export async function exportProductsToBuffer(format: "csv" | "xlsx"): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  const defaultWarehouse = await getDefaultWarehouse(db);

  const [allProducts, allVariants, allLevels, allCats, allBrands] =
    await Promise.all([
      db.select().from(products),
      db.select().from(productVariants),
      db
        .select()
        .from(inventoryLevels)
        .where(eq(inventoryLevels.warehouseId, defaultWarehouse.id)),
      db.select().from(categories),
      db.select().from(brands),
    ]);

  const productMap = new Map(allProducts.map((p) => [p.id, p]));
  const catMap = new Map(allCats.map((c) => [c.id, c]));
  const brandMap = new Map(allBrands.map((b) => [b.id, b]));
  const levelMap = new Map(allLevels.map((l) => [l.variantId, l]));

  const rows = allVariants.map((v) => {
    const p = productMap.get(v.productId);
    const cat = p ? catMap.get(p.categoryId) : undefined;
    const brand = p?.brandId ? brandMap.get(p.brandId) : undefined;
    const lvl = levelMap.get(v.id);

    return {
      title: p?.title ?? "",
      slug: p?.slug ?? "",
      category_slug: cat?.slug ?? "",
      brand_slug: brand?.slug ?? "",
      sku: v.sku,
      price: v.price,
      compare_at_price: v.compareAtPrice ?? "",
      cost_price: v.costPrice,
      stock: lvl?.availableQty ?? 0,
      weight_grams: v.weightGrams,
      options_json: JSON.stringify(v.optionValuesJson),
      is_preorder: v.isPreorder,
      is_active: v.isActive,
    };
  });

  const escapeFormula = (val: unknown) => {
    const s = String(val ?? "");
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  };

  const safeRows = rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = typeof v === "string" ? escapeFormula(v) : v;
    }
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(safeRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Catalog");

  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    return {
      buffer: Buffer.from(csv, "utf-8"),
      contentType: "text/csv; charset=utf-8",
      filename: "catalog-export.csv",
    };
  }

  const xlsxBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return {
    buffer: xlsxBuffer,
    contentType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: "catalog-export.xlsx",
  };
}
