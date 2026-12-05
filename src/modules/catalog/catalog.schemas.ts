import { z } from "zod";

const numericString = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === "number" ? v.toFixed(2) : v.trim()))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), "Must be a non-negative decimal (max 2 decimals)");

const nullableNumericString = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    return typeof v === "number" ? v.toFixed(2) : v.trim();
  })
  .refine(
    (v) => v === null || /^\d+(\.\d{1,2})?$/.test(v),
    "Must be a non-negative decimal (max 2 decimals)"
  );

export const categoryCreateSchema = z.object({
  parentId: z.string().uuid().nullable().optional(),
  name: z.string().min(1).max(150),
  slug: z.string().min(1).max(180).optional(),
  imageUrl: z.string().nullable().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  ogImageUrl: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

export const brandCreateSchema = z.object({
  name: z.string().min(1).max(150),
  slug: z.string().min(1).max(180).optional(),
  logoUrl: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const brandUpdateSchema = brandCreateSchema.partial();

export const productOptionInputSchema = z.object({
  name: z.string().min(1).max(100),
  values: z.array(z.string().min(1)).min(1),
  sortOrder: z.number().int().default(0),
});

export const productVariantInputSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z.string().min(1).max(100),
  optionValues: z.record(z.string()).default({}),
  price: numericString,
  compareAtPrice: nullableNumericString.optional(),
  costPrice: numericString.default("0.00"),
  weightGrams: z.number().int().min(0).default(0),
  imageUrl: z.string().nullable().optional(),
  isPreorder: z.boolean().default(false),
  isActive: z.boolean().default(true),
  initialStock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
});

export const productSpecInputSchema = z.object({
  specKey: z.string().min(1).max(120),
  specValue: z.string().min(1),
  sortOrder: z.number().int().default(0),
});

export const productCreateSchema = z.object({
  categoryId: z.string().uuid(),
  brandId: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  descriptionHtml: z.string().default(""),
  basePrice: numericString,
  compareAtPrice: nullableNumericString.optional(),
  costPrice: nullableNumericString.optional(),
  isPreorder: z.boolean().default(false),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  ogImageUrl: z.string().nullable().optional(),
  options: z.array(productOptionInputSchema).default([]),
  variants: z.array(productVariantInputSchema).default([]),
  specs: z.array(productSpecInputSchema).default([]),
  collectionIds: z.array(z.string().uuid()).default([]),
});

export const productUpdateSchema = productCreateSchema.partial();

export const stockAdjustmentSchema = z.object({
  variantId: z.string().uuid(),
  warehouseId: z.string().uuid().optional(),
  mode: z.enum(["set", "delta"]).default("set"),
  quantity: z.number().int(),
  lowStockThreshold: z.number().int().min(0).optional(),
  note: z.string().max(500).optional(),
});

export const reviewCreateSchema = z.object({
  reviewerName: z.string().min(1).max(120),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).default(""),
});

export const reviewModerateSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
});

export const bulkImportRowSchema = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  category_slug: z.string().min(1),
  brand_slug: z.string().optional().default(""),
  sku: z.string().min(1),
  price: numericString,
  compare_at_price: nullableNumericString.optional(),
  cost_price: numericString.default("0.00"),
  stock: z.coerce.number().int().min(0).default(0),
  weight_grams: z.coerce.number().int().min(0).default(0),
  options_json: z.string().optional().default("{}"),
  description_html: z.string().optional().default(""),
  is_preorder: z
    .union([z.boolean(), z.string(), z.number()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1" || v === 1),
  is_active: z
    .union([z.boolean(), z.string(), z.number()])
    .optional()
    .transform((v) =>
      v === undefined || v === ""
        ? true
        : v === true || v === "true" || v === "1" || v === 1
    ),
});
