import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { handleApiError, ok } from "@/lib/api-response";
import { listPublicProducts } from "@/modules/catalog/catalog.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const sp = req.nextUrl.searchParams;
    const minPriceRaw = sp.get("min_price");
    const maxPriceRaw = sp.get("max_price");
    const sortRaw = sp.get("sort");

    const result = await listPublicProducts({
      categorySlug: sp.get("category") ?? undefined,
      brandSlug: sp.get("brand") ?? undefined,
      search: sp.get("q") ?? undefined,
      minPrice: minPriceRaw ? Number(minPriceRaw) : undefined,
      maxPrice: maxPriceRaw ? Number(maxPriceRaw) : undefined,
      featured: sp.get("featured") === "true" ? true : undefined,
      inStockOnly: sp.get("in_stock") === "true" ? true : undefined,
      sort:
        sortRaw === "price_asc" || sortRaw === "price_desc"
          ? sortRaw
          : "newest",
      page: sp.get("page") ? Number(sp.get("page")) : 1,
      limit: sp.get("limit") ? Number(sp.get("limit")) : 24,
    });

    return ok(result, 200, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
