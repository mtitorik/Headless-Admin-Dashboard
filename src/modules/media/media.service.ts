import crypto from "crypto";
import sharp from "sharp";
import { AppError } from "@/lib/api-response";
import { getMediaStorageAdapter } from "./storage.adapter";

const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024; // 15MB raw upload limit
const MAX_VIDEO_INPUT_BYTES = 25 * 1024 * 1024; // 25MB short video proof limit

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const ALLOWED_VIDEO_MIME_TYPES = new Map<string, string>([
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["video/quicktime", "mov"],
]);

export interface UploadedImageResult {
  url: string;
  key: string;
  mimeType: "image/webp";
  width: number;
  height: number;
  sizeBytes: number;
}

export interface UploadedVideoResult {
  url: string;
  key: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Auto-resizes and converts any uploaded image into WebP via sharp before
 * persisting to the configured object storage adapter (local dev or S3/R2).
 * Never stores binary blobs in PostgreSQL.
 */
export async function processAndUploadImage(params: {
  buffer: Buffer;
  mimeType: string;
  folder?: string;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}): Promise<UploadedImageResult> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(params.mimeType)) {
    throw new AppError(
      `Unsupported image MIME type: ${params.mimeType}`,
      400,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }
  if (params.buffer.byteLength > MAX_IMAGE_INPUT_BYTES) {
    throw new AppError(
      "Image exceeds maximum allowed upload size (15MB)",
      413,
      "PAYLOAD_TOO_LARGE"
    );
  }

  const maxWidth = params.maxWidth ?? 1920;
  const maxHeight = params.maxHeight ?? 1920;
  const quality = params.quality ?? 82;

  let webpBuffer: Buffer;
  let info: sharp.OutputInfo;
  try {
    const result = await sharp(params.buffer)
      .rotate()
      .resize({
        width: maxWidth,
        height: maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });

    webpBuffer = result.data;
    info = result.info;
  } catch {
    throw new AppError("Failed to decode or process image file", 400, "INVALID_IMAGE");
  }

  const safeFolder = (params.folder ?? "general").replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;
  const key = `${safeFolder}/${filename}`;

  const storage = getMediaStorageAdapter();
  const stored = await storage.putObject({
    key,
    body: webpBuffer,
    contentType: "image/webp",
  });

  return {
    url: stored.url,
    key: stored.key,
    mimeType: "image/webp",
    width: info.width,
    height: info.height,
    sizeBytes: stored.sizeBytes,
  };
}

/**
 * Validates MIME type and strict max file size for short return/exchange proof videos.
 */
export async function validateAndUploadVideo(params: {
  buffer: Buffer;
  mimeType: string;
  folder?: string;
}): Promise<UploadedVideoResult> {
  const ext = ALLOWED_VIDEO_MIME_TYPES.get(params.mimeType);
  if (!ext) {
    throw new AppError(
      `Unsupported video MIME type: ${params.mimeType}. Allowed: mp4, webm, mov`,
      400,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }

  if (params.buffer.byteLength > MAX_VIDEO_INPUT_BYTES) {
    throw new AppError(
      "Video exceeds maximum allowed size (25MB)",
      413,
      "PAYLOAD_TOO_LARGE"
    );
  }

  // Verify video magic bytes (MP4/MOV ftyp at offset 4, or WebM EBML 0x1A45DFA3)
  const isMp4OrMov =
    params.buffer.byteLength >= 12 &&
    params.buffer.subarray(4, 8).toString("ascii") === "ftyp";
  const isWebm =
    params.buffer.byteLength >= 4 &&
    params.buffer[0] === 0x1a &&
    params.buffer[1] === 0x45 &&
    params.buffer[2] === 0xdf &&
    params.buffer[3] === 0xa3;

  if (!isMp4OrMov && !isWebm) {
    throw new AppError(
      "Invalid video file signature",
      400,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }

  const safeFolder = (params.folder ?? "proofs").replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const key = `${safeFolder}/${filename}`;

  const storage = getMediaStorageAdapter();
  const stored = await storage.putObject({
    key,
    body: params.buffer,
    contentType: params.mimeType,
  });

  return {
    url: stored.url,
    key: stored.key,
    mimeType: params.mimeType,
    sizeBytes: stored.sizeBytes,
  };
}
