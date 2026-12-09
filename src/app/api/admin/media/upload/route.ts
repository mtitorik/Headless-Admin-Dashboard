import { type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import {
  processAndUploadImage,
  validateAndUploadVideo,
} from "@/modules/media/media.service";

export async function POST(req: NextRequest) {
  try {
    await requireAdminApi(req, { resource: "media", action: "upload" });

    const formData = await req.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") ?? "cms");
    const kind = String(formData.get("kind") ?? "image");

    if (!(file instanceof File)) {
      throw new AppError("Missing 'file' field in multipart form data", 400, "MISSING_FILE");
    }

    const maxBytes = kind === "video" ? 25 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new AppError(
        `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`,
        413,
        "FILE_TOO_LARGE"
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (kind === "video") {
      const uploaded = await validateAndUploadVideo({
        buffer,
        mimeType: file.type,
        folder,
      });
      return ok(uploaded, 201);
    }

    const uploaded = await processAndUploadImage({
      buffer,
      mimeType: file.type,
      folder,
    });
    return ok(uploaded, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
