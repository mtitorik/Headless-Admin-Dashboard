import { type NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { handleApiError } from "@/lib/api-response";
import { exportProductsToBuffer } from "@/modules/catalog/bulk-import.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "products", action: "export" });
    const format =
      req.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const { buffer, contentType, filename } = await exportProductsToBuffer(format);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
