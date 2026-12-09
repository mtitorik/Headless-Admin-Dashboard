import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  cartItems,
  carts,
  inventoryLevels,
  products,
  productVariants,
  wishlistItems,
  wishlists,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { toNumericString } from "@/lib/utils";
import { getDefaultWarehouse } from "@/modules/inventory/inventory.service";

export interface CartIdentity {
  customerId?: string | null;
  customerPhone?: string | null;
  sessionToken?: string | null;
}

function assertIdentity(identity: CartIdentity) {
  if (!identity.customerId && !identity.sessionToken) {
    throw new AppError(
      "Either Customer Authorization or X-Session-Token header is required",
      400,
      "MISSING_SESSION_IDENTITY"
    );
  }
}

async function findCart(identity: CartIdentity) {
  if (identity.customerId) {
    const [c] = await db
      .select()
      .from(carts)
      .where(eq(carts.customerId, identity.customerId))
      .limit(1);
    return c ?? null;
  }
  if (identity.sessionToken) {
    const [c] = await db
      .select()
      .from(carts)
      .where(eq(carts.sessionToken, identity.sessionToken))
      .limit(1);
    return c ?? null;
  }
  return null;
}

async function getOrCreateCartLazily(identity: CartIdentity) {
  assertIdentity(identity);
  const existing = await findCart(identity);
  if (existing) return existing;

  const [created] = await db
    .insert(carts)
    .values({
      customerId: identity.customerId ?? null,
      sessionToken: identity.customerId ? null : (identity.sessionToken ?? null),
    })
    .returning();
  return created!;
}

/**
 * Lazy read: returns an empty cart without inserting a DB row if none exists.
 */
export async function getCart(identity: CartIdentity) {
  assertIdentity(identity);
  const cart = await findCart(identity);
  if (!cart) {
    return {
      cartId: null,
      items: [],
      subtotalAmount: "0.00",
      totalWeightGrams: 0,
      itemCount: 0,
    };
  }

  const rows = await db
    .select({
      item: cartItems,
      variant: productVariants,
      product: products,
    })
    .from(cartItems)
    .innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(eq(cartItems.cartId, cart.id));

  if (rows.length === 0) {
    return {
      cartId: cart.id,
      items: [],
      subtotalAmount: "0.00",
      totalWeightGrams: 0,
      itemCount: 0,
    };
  }

  const defaultWh = await getDefaultWarehouse(db);
  const variantIds = rows.map((r) => r.variant.id);
  const levels = await db
    .select()
    .from(inventoryLevels)
    .where(
      and(
        eq(inventoryLevels.warehouseId, defaultWh.id),
        inArray(inventoryLevels.variantId, variantIds)
      )
    );
  const levelMap = new Map(levels.map((l) => [l.variantId, l.availableQty]));

  let subtotal = 0;
  let totalWeightGrams = 0;
  let itemCount = 0;

  const items = rows.map((r) => {
    const unitPrice = Number.parseFloat(r.variant.price);
    const lineTotal = unitPrice * r.item.quantity;
    subtotal += lineTotal;
    totalWeightGrams += r.variant.weightGrams * r.item.quantity;
    itemCount += r.item.quantity;

    return {
      id: r.item.id,
      variantId: r.variant.id,
      productId: r.product.id,
      productTitle: r.product.title,
      productSlug: r.product.slug,
      sku: r.variant.sku,
      optionValues: r.variant.optionValuesJson,
      unitPrice: r.variant.price,
      lineTotal: toNumericString(lineTotal),
      quantity: r.item.quantity,
      weightGrams: r.variant.weightGrams,
      imageUrl: r.variant.imageUrl ?? r.product.ogImageUrl,
      isPreorder: r.variant.isPreorder || r.product.isPreorder,
      availableQty: levelMap.get(r.variant.id) ?? 0,
    };
  });

  return {
    cartId: cart.id,
    items,
    subtotalAmount: toNumericString(subtotal),
    totalWeightGrams,
    itemCount,
  };
}

/**
 * Adds an item to cart (lazily creating the cart row on first add).
 * Note: Per spec Section 3.1, stock is NOT reserved on cart add.
 */
export async function addCartItem(
  identity: CartIdentity,
  variantId: string,
  quantity: number
) {
  if (quantity <= 0) {
    throw new AppError("Quantity must be greater than 0", 400, "INVALID_QTY");
  }

  const [variant] = await db
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.id, variantId), eq(productVariants.isActive, true)))
    .limit(1);
  if (!variant) {
    throw new AppError("Product variant not found or inactive", 404, "VARIANT_NOT_FOUND");
  }

  const cart = await getOrCreateCartLazily(identity);

  const [existing] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variantId)))
    .limit(1);

  if (existing) {
    await db
      .update(cartItems)
      .set({ quantity: existing.quantity + quantity, updatedAt: new Date() })
      .where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({
      cartId: cart.id,
      variantId,
      quantity,
    });
  }

  await db
    .update(carts)
    .set({ updatedAt: new Date() })
    .where(eq(carts.id, cart.id));

  return getCart(identity);
}

export async function updateCartItemQuantity(
  identity: CartIdentity,
  variantId: string,
  quantity: number
) {
  assertIdentity(identity);
  const cart = await findCart(identity);
  if (!cart) return getCart(identity);

  if (quantity <= 0) {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variantId)));
  } else {
    await db
      .update(cartItems)
      .set({ quantity, updatedAt: new Date() })
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variantId)));
  }

  await db
    .update(carts)
    .set({ updatedAt: new Date() })
    .where(eq(carts.id, cart.id));

  return getCart(identity);
}

export async function clearCart(identity: CartIdentity) {
  const cart = await findCart(identity);
  if (!cart) return;
  await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
}

// ---------- Wishlists (Lazy) ----------

async function findWishlist(identity: CartIdentity) {
  if (identity.customerId) {
    const [w] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.customerId, identity.customerId))
      .limit(1);
    return w ?? null;
  }
  if (identity.sessionToken) {
    const [w] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.sessionToken, identity.sessionToken))
      .limit(1);
    return w ?? null;
  }
  return null;
}

export async function getWishlist(identity: CartIdentity) {
  assertIdentity(identity);
  const wl = await findWishlist(identity);
  if (!wl) return { wishlistId: null, items: [] };

  const rows = await db
    .select({
      item: wishlistItems,
      product: products,
    })
    .from(wishlistItems)
    .innerJoin(products, eq(wishlistItems.productId, products.id))
    .where(eq(wishlistItems.wishlistId, wl.id));

  return {
    wishlistId: wl.id,
    items: rows.map((r) => ({
      id: r.item.id,
      productId: r.product.id,
      variantId: r.item.variantId,
      title: r.product.title,
      slug: r.product.slug,
      basePrice: r.product.basePrice,
      ogImageUrl: r.product.ogImageUrl,
      createdAt: r.item.createdAt,
    })),
  };
}

export async function addWishlistItem(
  identity: CartIdentity,
  productId: string,
  variantId?: string | null
) {
  assertIdentity(identity);
  let wl = await findWishlist(identity);
  if (!wl) {
    const [created] = await db
      .insert(wishlists)
      .values({
        customerId: identity.customerId ?? null,
        sessionToken: identity.customerId ? null : (identity.sessionToken ?? null),
      })
      .returning();
    wl = created!;
  }

  await db
    .insert(wishlistItems)
    .values({
      wishlistId: wl.id,
      productId,
      variantId: variantId ?? null,
    })
    .onConflictDoNothing();

  await db
    .update(wishlists)
    .set({ updatedAt: new Date() })
    .where(eq(wishlists.id, wl.id));

  return getWishlist(identity);
}

export async function removeWishlistItem(
  identity: CartIdentity,
  productId: string
) {
  assertIdentity(identity);
  const wl = await findWishlist(identity);
  if (!wl) return getWishlist(identity);

  await db
    .delete(wishlistItems)
    .where(
      and(eq(wishlistItems.wishlistId, wl.id), eq(wishlistItems.productId, productId))
    );

  return getWishlist(identity);
}
