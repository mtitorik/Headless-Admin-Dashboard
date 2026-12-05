import { z } from "zod";

const nullableIsoDate = z
  .string()
  .datetime({ offset: true })
  .or(z.string().min(1))
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d;
  });

export const storeSettingsUpdateSchema = z.object({
  storeName: z.string().min(1).max(150).optional(),
  currencyCode: z.string().min(1).max(10).optional(),
  currencySymbol: z.string().min(1).max(10).optional(),
  stockReservationMinutes: z.number().int().min(1).max(1440).optional(),
  requirePrepaidDeliveryFee: z.boolean().optional(),
  refundsEnabled: z.boolean().optional(),
  returnWindowDays: z.number().int().min(0).max(365).optional(),
  coinsPerCurrencyUnit: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  coinRedemptionValue: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  notificationsConfigJson: z.record(z.unknown()).optional(),
});

export const navigationMenuCreateSchema = z.object({
  location: z.enum(["header", "footer"]),
  label: z.string().min(1).max(120),
  urlOrPath: z.string().min(1).max(500),
  parentId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const navigationMenuUpdateSchema = navigationMenuCreateSchema.partial();

export const heroSlideCreateSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().nullable().optional(),
  desktopImageUrl: z.string().min(1),
  mobileImageUrl: z.string().nullable().optional(),
  ctaLabel: z.string().max(80).nullable().optional(),
  ctaUrl: z.string().max(500).nullable().optional(),
  startsAt: nullableIsoDate,
  endsAt: nullableIsoDate,
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const heroSlideUpdateSchema = heroSlideCreateSchema.partial();

export const bannerCreateSchema = z.object({
  slotKey: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  imageUrl: z.string().min(1),
  targetUrl: z.string().max(500).nullable().optional(),
  startsAt: nullableIsoDate,
  endsAt: nullableIsoDate,
  isActive: z.boolean().default(true),
});

export const bannerUpdateSchema = bannerCreateSchema.partial();

export const staticPageCreateSchema = z.object({
  slug: z.string().min(1).max(180),
  title: z.string().min(1).max(255),
  contentHtml: z.string().default(""),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDescription: z.string().nullable().optional(),
  ogImageUrl: z.string().nullable().optional(),
  isPublished: z.boolean().default(false),
});

export const staticPageUpdateSchema = staticPageCreateSchema.partial();

export const slugRedirectCreateSchema = z.object({
  entityType: z.enum(["product", "category", "page"]),
  oldSlug: z.string().min(1).max(255),
  newSlug: z.string().min(1).max(255),
  httpStatus: z.number().int().min(301).max(308).default(301),
});

export const popupCreateSchema = z.object({
  title: z.string().min(1, "Popup title is required").max(200),
  subtitle: z.string().max(600).nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  ctaLabel: z.string().max(80).nullable().optional(),
  ctaUrl: z.string().max(500).nullable().optional(),
  couponCode: z
    .string()
    .max(60)
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().toUpperCase() : null)),
  triggerType: z
    .enum(["on_load", "delay", "scroll", "exit_intent"])
    .default("delay"),
  triggerValue: z.number().int().min(0).max(300).default(5),
  frequency: z
    .enum(["once_per_session", "once_per_day", "always"])
    .default("once_per_session"),
  targetPage: z.enum(["all", "home", "product", "cart"]).default("all"),
  startsAt: nullableIsoDate,
  endsAt: nullableIsoDate,
  isActive: z.boolean().default(true),
});

export const popupUpdateSchema = popupCreateSchema.partial();
