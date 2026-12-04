import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import {
  getGuestSessionTokenFromRequest,
  getOptionalCustomerFromRequest,
} from "@/lib/customer-auth";
import {
  addCartItem,
  clearCart,
  getCart,
  updateCartItemQuantity,
} from "@/modules/checkout/cart.service";

const itemSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(0),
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
    return ok(await getCart(getIdentity(req)), 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = itemSchema.parse(await req.json());
    return ok(
      await addCartItem(getIdentity(req), body.variantId, body.quantity),
      200,
      headers
    );
  } catch (err) {
    return handleApiError(err, headers);
  }
}

export async function PATCH(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const body = itemSchema.parse(await req.json());
    return ok(
      await updateCartItemQuantity(getIdentity(req), body.variantId, body.quantity),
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
    await clearCart(getIdentity(req));
    return ok({ cleared: true }, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
