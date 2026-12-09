import crypto from "crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import {
  cartItems,
  carts,
  customerOtpCodes,
  customers,
  customerWallets,
  wishlistItems,
  wishlists,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { normalizePhone } from "@/lib/phone";

const OTP_TTL_MS = 1000 * 60 * 10; // 10 minutes
const CUSTOMER_TOKEN_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

export interface CustomerTokenPayload {
  sub: string; // customer id
  phone: string;
  exp: number;
}

function hashOtp(phone: string, code: string): string {
  return crypto.createHash("sha256").update(`${phone}:${code}`).digest("hex");
}

export function signCustomerToken(customerId: string, phone: string): string {
  const env = getEnv();
  const payload: CustomerTokenPayload = {
    sub: customerId,
    phone,
    exp: Math.floor(Date.now() / 1000) + CUSTOMER_TOKEN_TTL_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", env.SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCustomerToken(token: string): CustomerTokenPayload | null {
  try {
    const env = getEnv();
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac("sha256", env.SESSION_SECRET)
      .update(encoded)
      .digest("base64url");

    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as CustomerTokenPayload;

    if (!payload.sub || !payload.phone || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export async function requestCustomerOtp(input: {
  phone: string;
  purpose?: "login" | "wallet_redeem";
}): Promise<{ phone: string; expiresAt: Date; devCode?: string }> {
  const phone = normalizePhone(input.phone);
  const purpose = input.purpose ?? "login";
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashOtp(phone, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  const now = new Date();
  // Invalidate any prior unconsumed OTPs for the same phone & purpose
  await db
    .update(customerOtpCodes)
    .set({ consumedAt: now })
    .where(
      and(
        eq(customerOtpCodes.phone, phone),
        eq(customerOtpCodes.purpose, purpose),
        isNull(customerOtpCodes.consumedAt)
      )
    );

  await db.insert(customerOtpCodes).values({
    phone,
    codeHash,
    purpose,
    expiresAt,
  });

  if (process.env.NODE_ENV !== "production") {
    console.info(`[OTP:${purpose}] Phone=${phone} Code=${code}`);
  }

  return {
    phone,
    expiresAt,
    ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}),
  };
}

export async function verifyOtpCodeOnly(
  phoneRaw: string,
  code: string,
  purpose: "login" | "wallet_redeem"
): Promise<string> {
  const phone = normalizePhone(phoneRaw);
  const codeHash = hashOtp(phone, code.trim());

  const [otp] = await db
    .select()
    .from(customerOtpCodes)
    .where(
      and(
        eq(customerOtpCodes.phone, phone),
        eq(customerOtpCodes.purpose, purpose),
        eq(customerOtpCodes.codeHash, codeHash),
        isNull(customerOtpCodes.consumedAt),
        gt(customerOtpCodes.expiresAt, new Date())
      )
    )
    .orderBy(desc(customerOtpCodes.createdAt))
    .limit(1);

  if (!otp) {
    throw new AppError("Invalid or expired OTP code", 401, "INVALID_OTP");
  }

  await db
    .update(customerOtpCodes)
    .set({ consumedAt: new Date() })
    .where(eq(customerOtpCodes.id, otp.id));

  return phone;
}

export async function verifyCustomerOtpAndLogin(input: {
  phone: string;
  code: string;
  name?: string;
  guestSessionToken?: string;
}) {
  const phone = await verifyOtpCodeOnly(input.phone, input.code, "login");

  return withTransaction(async (tx) => {
    let [customer] = await tx
      .select()
      .from(customers)
      .where(eq(customers.phone, phone))
      .limit(1);

    if (!customer) {
      const [created] = await tx
        .insert(customers)
        .values({
          name: input.name?.trim() || "Customer",
          phone,
          isVerified: true,
        })
        .returning();
      customer = created!;
    } else if (!customer.isVerified) {
      const [updated] = await tx
        .update(customers)
        .set({ isVerified: true, updatedAt: new Date() })
        .where(eq(customers.id, customer.id))
        .returning();
      customer = updated!;
    }

    // Link any pre-existing phone-anchored guest wallet to this customer account
    await tx
      .update(customerWallets)
      .set({ customerId: customer.id, updatedAt: new Date() })
      .where(eq(customerWallets.phone, phone));

    // Merge guest cart and wishlist into customer account if session token provided
    if (input.guestSessionToken) {
      const [guestCart] = await tx
        .select()
        .from(carts)
        .where(eq(carts.sessionToken, input.guestSessionToken))
        .limit(1);

      if (guestCart) {
        let [customerCart] = await tx
          .select()
          .from(carts)
          .where(eq(carts.customerId, customer.id))
          .limit(1);

        if (!customerCart) {
          const [createdCart] = await tx
            .insert(carts)
            .values({ customerId: customer.id })
            .returning();
          customerCart = createdCart!;
        }

        const gItems = await tx
          .select()
          .from(cartItems)
          .where(eq(cartItems.cartId, guestCart.id));

        for (const item of gItems) {
          const [existing] = await tx
            .select()
            .from(cartItems)
            .where(
              and(
                eq(cartItems.cartId, customerCart.id),
                eq(cartItems.variantId, item.variantId)
              )
            )
            .limit(1);

          if (existing) {
            await tx
              .update(cartItems)
              .set({
                quantity: existing.quantity + item.quantity,
                updatedAt: new Date(),
              })
              .where(eq(cartItems.id, existing.id));
          } else {
            await tx.insert(cartItems).values({
              cartId: customerCart.id,
              variantId: item.variantId,
              quantity: item.quantity,
            });
          }
        }

        await tx.delete(carts).where(eq(carts.id, guestCart.id));
      }

      const [guestWishlist] = await tx
        .select()
        .from(wishlists)
        .where(eq(wishlists.sessionToken, input.guestSessionToken))
        .limit(1);

      if (guestWishlist) {
        let [customerWishlist] = await tx
          .select()
          .from(wishlists)
          .where(eq(wishlists.customerId, customer.id))
          .limit(1);

        if (!customerWishlist) {
          const [createdWl] = await tx
            .insert(wishlists)
            .values({ customerId: customer.id })
            .returning();
          customerWishlist = createdWl!;
        }

        const gWlItems = await tx
          .select()
          .from(wishlistItems)
          .where(eq(wishlistItems.wishlistId, guestWishlist.id));

        for (const item of gWlItems) {
          await tx
            .insert(wishlistItems)
            .values({
              wishlistId: customerWishlist.id,
              productId: item.productId,
              variantId: item.variantId,
            })
            .onConflictDoNothing();
        }

        await tx.delete(wishlists).where(eq(wishlists.id, guestWishlist.id));
      }
    }

    const token = signCustomerToken(customer.id, customer.phone);
    return {
      token,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        isVerified: customer.isVerified,
      },
    };
  });
}
