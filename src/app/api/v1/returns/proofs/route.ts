import { type NextRequest, NextResponse } from "next/server";
import { buildCorsHeaders, getClientIp, requirePublishableApiKey } from "@/lib/api-auth";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { getOptionalCustomerFromRequest } from "@/lib/customer-auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  processAndUploadImage,
  validateAndUploadVideo,
} from "@/modules/media/media.service";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req);
  try {
    requirePublishableApiKey(req);
    const customer = getOptionalCustomerFromRequest(req);
    if (!customer) {
      throw new AppError(
        "Customer authentication required to upload return proofs",
        401,
        "CUSTOMER_AUTH_REQUIRED"
      );
    }
    enforceRateLimit({
      key: `return-proof:ip:${getClientIp(req)}`,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError("Missing 'file' field", 400, "MISSING_FILE");
    }

    const isVideo = file.type.startsWith("video/");
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      throw new AppError(
        `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`,
        413,
        "FILE_TOO_LARGE"
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (isVideo) {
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
