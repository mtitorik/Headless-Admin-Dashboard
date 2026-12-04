import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  getGuestSessionTokenFromRequest,
  getOptionalCustomerFromRequest,
} from "@/lib/customer-auth";
import {
  addWishlistItem,
  getWishlist,
  removeWishlistItem,
} from "@/modules/checkout/cart.service";

const addSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullable().optional(),
});

const removeSchema = z.object({
  productId: z.string().uuid(),
});

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

function getIdentity(req: NextRequest) {
  const customer = getOptionalCustomerFromRequest(req);
  return {
    customerId: customer?.sub ?? null,
    sessionToken: getGuestSessionTokenFromRequest(req),
  };
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    return ok(await getWishlist(getIdentity(req)), 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = addSchema.parse(await req.json());
    return ok(
      await addWishlistItem(getIdentity(req), body.productId, body.variantId),
      200,
      headers
    );
  } catch (err) {
    return handleApiError(err, headers);
  }
}

export async function DELETE(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = removeSchema.parse(await req.json());
    return ok(
      await removeWishlistItem(getIdentity(req), body.productId),
      200,
      headers
    );
  } catch (err) {
    return handleApiError(err, headers);
  }
}
