import { and, asc, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import {
  banners,
  heroSlides,
  navigationMenus,
  slugRedirects,
  staticPages,
  storefrontPopups,
  storeSettings,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";
import type { z } from "zod";
import type {
  bannerCreateSchema,
  bannerUpdateSchema,
  heroSlideCreateSchema,
  heroSlideUpdateSchema,
  navigationMenuCreateSchema,
  navigationMenuUpdateSchema,
  popupCreateSchema,
  popupUpdateSchema,
  slugRedirectCreateSchema,
  staticPageCreateSchema,
  staticPageUpdateSchema,
  storeSettingsUpdateSchema,
} from "./cms.schemas";

export interface AuditContext {
  staffUserId: string;
  ipAddress?: string;
}

// ---------- Store Settings ----------

const STORE_SETTINGS_TTL_MS = 30_000;
let cachedStoreSettings: {
  value: typeof storeSettings.$inferSelect;
  expiresAt: number;
} | null = null;

export async function getStoreSettings() {
  if (cachedStoreSettings && cachedStoreSettings.expiresAt > Date.now()) {
    return cachedStoreSettings.value;
  }

  const [settings] = await db
    .select()
    .from(storeSettings)
    .where(eq(storeSettings.singletonKey, "default"))
    .limit(1);

  if (!settings) {
    const [created] = await db
      .insert(storeSettings)
      .values({ singletonKey: "default" })
      .returning();
    cachedStoreSettings = {
      value: created!,
      expiresAt: Date.now() + STORE_SETTINGS_TTL_MS,
    };
    return created!;
  }
  cachedStoreSettings = {
    value: settings,
    expiresAt: Date.now() + STORE_SETTINGS_TTL_MS,
  };
  return settings;
}

export async function updateStoreSettings(
  input: z.infer<typeof storeSettingsUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(storeSettings)
      .where(eq(storeSettings.singletonKey, "default"))
      .limit(1);

    if (!before) {
      throw new AppError("Store settings not initialized", 404, "NOT_FOUND");
    }

    const [after] = await tx
      .update(storeSettings)
      .set({
        ...input,
        updatedAt: new Date(),
      })
      .where(eq(storeSettings.id, before.id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "STORE_SETTINGS_UPDATED",
      entityType: "store_settings",
      entityId: before.id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });

    cachedStoreSettings = {
      value: after!,
      expiresAt: Date.now() + STORE_SETTINGS_TTL_MS,
    };
    return after!;
  });
}

// ---------- Navigation Menus ----------

export async function listNavigationMenus() {
  return db
    .select()
    .from(navigationMenus)
    .orderBy(asc(navigationMenus.location), asc(navigationMenus.sortOrder));
}

export async function createNavigationMenu(
  input: z.infer<typeof navigationMenuCreateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [created] = await tx.insert(navigationMenus).values(input).returning();
    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_MENU_CREATED",
      entityType: "navigation_menu",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function updateNavigationMenu(
  id: string,
  input: z.infer<typeof navigationMenuUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(navigationMenus)
      .where(eq(navigationMenus.id, id))
      .limit(1);
    if (!before) throw new AppError("Menu item not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(navigationMenus)
      .set(input)
      .where(eq(navigationMenus.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_MENU_UPDATED",
      entityType: "navigation_menu",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deleteNavigationMenu(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(navigationMenus)
      .where(eq(navigationMenus.id, id))
      .returning();
    if (!deleted) throw new AppError("Menu item not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_MENU_DELETED",
      entityType: "navigation_menu",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Hero Slides ----------

export async function listHeroSlides() {
  return db
    .select()
    .from(heroSlides)
    .orderBy(asc(heroSlides.sortOrder), desc(heroSlides.createdAt));
}

export async function createHeroSlide(
  input: z.infer<typeof heroSlideCreateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [created] = await tx.insert(heroSlides).values(input).returning();
    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_HERO_SLIDE_CREATED",
      entityType: "hero_slide",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function updateHeroSlide(
  id: string,
  input: z.infer<typeof heroSlideUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(heroSlides)
      .where(eq(heroSlides.id, id))
      .limit(1);
    if (!before) throw new AppError("Hero slide not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(heroSlides)
      .set(input)
      .where(eq(heroSlides.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_HERO_SLIDE_UPDATED",
      entityType: "hero_slide",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deleteHeroSlide(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(heroSlides)
      .where(eq(heroSlides.id, id))
      .returning();
    if (!deleted) throw new AppError("Hero slide not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_HERO_SLIDE_DELETED",
      entityType: "hero_slide",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Banners ----------

export async function listBanners() {
  return db
    .select()
    .from(banners)
    .orderBy(asc(banners.slotKey), desc(banners.createdAt));
}

export async function createBanner(
  input: z.infer<typeof bannerCreateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [created] = await tx.insert(banners).values(input).returning();
    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_BANNER_CREATED",
      entityType: "banner",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function updateBanner(
  id: string,
  input: z.infer<typeof bannerUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(banners)
      .where(eq(banners.id, id))
      .limit(1);
    if (!before) throw new AppError("Banner not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(banners)
      .set(input)
      .where(eq(banners.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_BANNER_UPDATED",
      entityType: "banner",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deleteBanner(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(banners)
      .where(eq(banners.id, id))
      .returning();
    if (!deleted) throw new AppError("Banner not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_BANNER_DELETED",
      entityType: "banner",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Static Pages ----------

export async function listStaticPages() {
  return db.select().from(staticPages).orderBy(desc(staticPages.updatedAt));
}

export async function createStaticPage(
  input: z.infer<typeof staticPageCreateSchema>,
  ctx: AuditContext
) {
  const normalizedSlug = slugify(input.slug);
  if (!normalizedSlug) {
    throw new AppError("Invalid slug", 400, "INVALID_SLUG");
  }

  return withTransaction(async (tx) => {
    const [created] = await tx
      .insert(staticPages)
      .values({ ...input, slug: normalizedSlug })
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_PAGE_CREATED",
      entityType: "static_page",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function updateStaticPage(
  id: string,
  input: z.infer<typeof staticPageUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(staticPages)
      .where(eq(staticPages.id, id))
      .limit(1);
    if (!before) throw new AppError("Static page not found", 404, "NOT_FOUND");

    const nextSlug = input.slug ? slugify(input.slug) : before.slug;
    if (!nextSlug) throw new AppError("Invalid slug", 400, "INVALID_SLUG");

    const [after] = await tx
      .update(staticPages)
      .set({ ...input, slug: nextSlug, updatedAt: new Date() })
      .where(eq(staticPages.id, id))
      .returning();

    // Auto-record 301 SEO redirect whenever a page slug changes
    if (nextSlug !== before.slug) {
      await tx
        .insert(slugRedirects)
        .values({
          entityType: "page",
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
      action: "CMS_PAGE_UPDATED",
      entityType: "static_page",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deleteStaticPage(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(staticPages)
      .where(eq(staticPages.id, id))
      .returning();
    if (!deleted) throw new AppError("Static page not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_PAGE_DELETED",
      entityType: "static_page",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Slug Redirects ----------

export async function listSlugRedirects() {
  return db.select().from(slugRedirects).orderBy(desc(slugRedirects.createdAt));
}

export async function createSlugRedirect(
  input: z.infer<typeof slugRedirectCreateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [created] = await tx
      .insert(slugRedirects)
      .values(input)
      .onConflictDoUpdate({
        target: [slugRedirects.entityType, slugRedirects.oldSlug],
        set: { newSlug: input.newSlug, httpStatus: input.httpStatus },
      })
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_REDIRECT_UPSERTED",
      entityType: "slug_redirect",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function deleteSlugRedirect(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(slugRedirects)
      .where(eq(slugRedirects.id, id))
      .returning();
    if (!deleted) throw new AppError("Redirect not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_REDIRECT_DELETED",
      entityType: "slug_redirect",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}

// ---------- Public Storefront CMS Queries ----------

export async function getPublicCmsBundle() {
  const now = new Date();

  const [settings, menus, slides, activeBanners] = await Promise.all([
    getStoreSettings(),
    db
      .select()
      .from(navigationMenus)
      .where(eq(navigationMenus.isActive, true))
      .orderBy(asc(navigationMenus.location), asc(navigationMenus.sortOrder)),
    db
      .select()
      .from(heroSlides)
      .where(
        and(
          eq(heroSlides.isActive, true),
          or(isNull(heroSlides.startsAt), lte(heroSlides.startsAt, now)),
          or(isNull(heroSlides.endsAt), gte(heroSlides.endsAt, now))
        )
      )
      .orderBy(asc(heroSlides.sortOrder)),
    db
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.isActive, true),
          or(isNull(banners.startsAt), lte(banners.startsAt, now)),
          or(isNull(banners.endsAt), gte(banners.endsAt, now))
        )
      )
      .orderBy(asc(banners.slotKey)),
  ]);

  return {
    store: {
      storeName: settings.storeName,
      currencyCode: settings.currencyCode,
      currencySymbol: settings.currencySymbol,
      requirePrepaidDeliveryFee: settings.requirePrepaidDeliveryFee,
      refundsEnabled: settings.refundsEnabled,
      returnWindowDays: settings.returnWindowDays,
    },
    menus: {
      header: menus.filter((m) => m.location === "header"),
      footer: menus.filter((m) => m.location === "footer"),
    },
    heroSlides: slides,
    banners: activeBanners,
  };
}

export async function getPublicStaticPageBySlug(slug: string) {
  const [page] = await db
    .select()
    .from(staticPages)
    .where(and(eq(staticPages.slug, slug), eq(staticPages.isPublished, true)))
    .limit(1);

  if (page) {
    return { type: "page" as const, page };
  }

  const [redirect] = await db
    .select()
    .from(slugRedirects)
    .where(
      and(
        eq(slugRedirects.entityType, "page"),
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

export async function resolvePublicSlugRedirect(
  entityType: "product" | "category" | "page",
  oldSlug: string
) {
  const [redirect] = await db
    .select()
    .from(slugRedirects)
    .where(
      and(
        eq(slugRedirects.entityType, entityType),
        eq(slugRedirects.oldSlug, oldSlug)
      )
    )
    .limit(1);
  return redirect ?? null;
}

// ---------- Storefront Popups ----------

export async function listPopups() {
  return db
    .select()
    .from(storefrontPopups)
    .orderBy(desc(storefrontPopups.createdAt));
}

export async function listActiveStorefrontPopups(targetPage?: string) {
  const now = new Date();
  const rows = await db
    .select()
    .from(storefrontPopups)
    .where(
      and(
        eq(storefrontPopups.isActive, true),
        or(isNull(storefrontPopups.startsAt), lte(storefrontPopups.startsAt, now)),
        or(isNull(storefrontPopups.endsAt), gte(storefrontPopups.endsAt, now))
      )
    )
    .orderBy(desc(storefrontPopups.createdAt));

  if (!targetPage || targetPage === "all") return rows;
  return rows.filter(
    (p) => p.targetPage === "all" || p.targetPage === targetPage
  );
}

export async function createPopup(
  input: z.infer<typeof popupCreateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [created] = await tx
      .insert(storefrontPopups)
      .values({
        title: input.title.trim(),
        subtitle: input.subtitle?.trim() || null,
        imageUrl: input.imageUrl || null,
        ctaLabel: input.ctaLabel?.trim() || null,
        ctaUrl: input.ctaUrl?.trim() || null,
        couponCode: input.couponCode ?? null,
        triggerType: input.triggerType,
        triggerValue: input.triggerValue,
        frequency: input.frequency,
        targetPage: input.targetPage,
        startsAt: input.startsAt ?? null,
        endsAt: input.endsAt ?? null,
        isActive: input.isActive,
      })
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_POPUP_CREATED",
      entityType: "storefront_popup",
      entityId: created!.id,
      afterJson: created as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return created!;
  });
}

export async function updatePopup(
  id: string,
  input: z.infer<typeof popupUpdateSchema>,
  ctx: AuditContext
) {
  return withTransaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(storefrontPopups)
      .where(eq(storefrontPopups.id, id))
      .limit(1);
    if (!before) throw new AppError("Popup not found", 404, "NOT_FOUND");

    const [after] = await tx
      .update(storefrontPopups)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.subtitle !== undefined
          ? { subtitle: input.subtitle?.trim() || null }
          : {}),
        ...(input.imageUrl !== undefined
          ? { imageUrl: input.imageUrl || null }
          : {}),
        ...(input.ctaLabel !== undefined
          ? { ctaLabel: input.ctaLabel?.trim() || null }
          : {}),
        ...(input.ctaUrl !== undefined
          ? { ctaUrl: input.ctaUrl?.trim() || null }
          : {}),
        ...(input.couponCode !== undefined
          ? { couponCode: input.couponCode }
          : {}),
        ...(input.triggerType !== undefined
          ? { triggerType: input.triggerType }
          : {}),
        ...(input.triggerValue !== undefined
          ? { triggerValue: input.triggerValue }
          : {}),
        ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
        ...(input.targetPage !== undefined
          ? { targetPage: input.targetPage }
          : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
        ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(storefrontPopups.id, id))
      .returning();

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_POPUP_UPDATED",
      entityType: "storefront_popup",
      entityId: id,
      beforeJson: before as unknown as Record<string, unknown>,
      afterJson: after as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return after!;
  });
}

export async function deletePopup(id: string, ctx: AuditContext) {
  return withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(storefrontPopups)
      .where(eq(storefrontPopups.id, id))
      .returning();
    if (!deleted) throw new AppError("Popup not found", 404, "NOT_FOUND");

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: ctx.staffUserId,
      action: "CMS_POPUP_DELETED",
      entityType: "storefront_popup",
      entityId: id,
      beforeJson: deleted as unknown as Record<string, unknown>,
      ipAddress: ctx.ipAddress ?? null,
    });
    return deleted;
  });
}
