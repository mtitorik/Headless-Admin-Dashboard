import fs from "fs/promises";
import path from "path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getEnv } from "@/lib/env";

export interface StoredObject {
  key: string;
  url: string;
  sizeBytes: number;
  contentType: string;
}

export interface MediaStorageAdapter {
  putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObject>;
}

class LocalDiskStorageAdapter implements MediaStorageAdapter {
  private readonly baseDir: string;

  constructor() {
    this.baseDir = path.join(process.cwd(), "public", "uploads");
  }

  async putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObject> {
    const safeKey = params.key.replace(/^\/+/, "").replace(/\.\./g, "");
    const targetPath = path.join(this.baseDir, safeKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, params.body);

    return {
      key: safeKey,
      url: `/uploads/${safeKey}`,
      sizeBytes: params.body.byteLength,
      contentType: params.contentType,
    };
  }
}

class S3StorageAdapter implements MediaStorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor() {
    const env = getEnv();
    if (
      !env.S3_BUCKET ||
      !env.S3_ACCESS_KEY_ID ||
      !env.S3_SECRET_ACCESS_KEY ||
      !env.S3_PUBLIC_BASE_URL
    ) {
      throw new Error(
        "S3 storage driver selected, but S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, or S3_PUBLIC_BASE_URL is missing"
      );
    }

    this.bucket = env.S3_BUCKET;
    this.publicBaseUrl = env.S3_PUBLIC_BASE_URL.replace(/\/+$/, "");
    this.client = new S3Client({
      region: env.S3_REGION || "auto",
      endpoint: env.S3_ENDPOINT || undefined,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }

  async putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoredObject> {
    const safeKey = params.key.replace(/^\/+/, "").replace(/\.\./g, "");
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: params.body,
        ContentType: params.contentType,
      })
    );

    return {
      key: safeKey,
      url: `${this.publicBaseUrl}/${safeKey}`,
      sizeBytes: params.body.byteLength,
      contentType: params.contentType,
    };
  }
}

let cachedAdapter: MediaStorageAdapter | null = null;

export function getMediaStorageAdapter(): MediaStorageAdapter {
  if (cachedAdapter) return cachedAdapter;
  const env = getEnv();
  cachedAdapter =
    env.STORAGE_DRIVER === "s3"
      ? new S3StorageAdapter()
      : new LocalDiskStorageAdapter();
  return cachedAdapter;
}
