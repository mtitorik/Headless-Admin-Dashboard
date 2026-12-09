import { z } from "zod";

const DEV_DEFAULT_SECRETS = new Set([
  "dev-session-secret-change-me-at-least-32-chars",
  "dev-csrf-secret-change-me-at-least-32-chars",
  "dev-cron-secret-change-me",
  "pk_dev_headless_storefront_key",
  "whsec_dev_payment_secret",
  "whsec_dev_courier_secret",
]);

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    APP_URL: z.string().url().default("http://localhost:3000"),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    SESSION_SECRET: z.string().min(16).default("dev-session-secret-change-me-at-least-32-chars"),
    CSRF_SECRET: z.string().min(16).default("dev-csrf-secret-change-me-at-least-32-chars"),
    CRON_SECRET: z.string().min(8).default("dev-cron-secret-change-me"),
    STOREFRONT_API_KEY: z.string().min(8).default("pk_dev_headless_storefront_key"),
    STOREFRONT_ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
    DEFAULT_PHONE_COUNTRY_CODE: z.string().default("+880"),
    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().default("auto"),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PUBLIC_BASE_URL: z.string().optional(),
    PAYMENT_WEBHOOK_SECRET: z.string().default("whsec_dev_payment_secret"),
    COURIER_WEBHOOK_SECRET: z.string().default("whsec_dev_courier_secret"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;
    const secretKeys = [
      "SESSION_SECRET",
      "CSRF_SECRET",
      "CRON_SECRET",
      "STOREFRONT_API_KEY",
      "PAYMENT_WEBHOOK_SECRET",
      "COURIER_WEBHOOK_SECRET",
    ] as const;

    for (const key of secretKeys) {
      if (DEV_DEFAULT_SECRETS.has(data[key])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} must be set to a non-default production secret`,
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
