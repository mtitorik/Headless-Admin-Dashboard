import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getClientIp } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { importProductsFromSpreadsheet } from "@/modules/catalog/bulk-import.service";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminApi(req, {
      resource: "products",
      action: "import",
    });
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("Missing 'file' upload (.csv or .xlsx)", 400, "MISSING_FILE");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new AppError("Spreadsheet exceeds 10MB import limit", 413, "FILE_TOO_LARGE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const summary = await importProductsFromSpreadsheet(buffer, {
      staffUserId: admin.user.id,
      ipAddress: getClientIp(req),
    });
    return ok(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
