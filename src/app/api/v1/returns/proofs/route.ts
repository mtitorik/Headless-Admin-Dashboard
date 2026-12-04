import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, requirePublishableApiKey } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import {
  processAndUploadImage,
  validateAndUploadVideo,
} from "@/modules/media/media.service";

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * Storefront self-service return/exchange proof uploader:
 * - Images: auto-converted to WebP via sharp.
 * - Short videos: strict MIME + <=25MB validation.
 */
export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError("Missing 'file' field", 400, "MISSING_FILE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (file.type.startsWith("video/")) {
      const uploaded = await validateAndUploadVideo({
        buffer,
        mimeType: file.type,
        folder: "return-proofs",
      });
      return ok({ mediaType: "video" as const, ...uploaded }, 201, headers);
    }

    const uploaded = await processAndUploadImage({
      buffer,
      mimeType: file.type,
      folder: "return-proofs",
    });
    return ok({ mediaType: "image" as const, ...uploaded }, 201, headers);
  } catch (err) {
    return handleApiError(err, headers);
  }
}
