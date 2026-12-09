import { AppError } from "./api-response";

interface Bucket {
  timestamps: number[];
}

const MAX_KEYS = 10_000;
const buckets = new Map<string, Bucket>();

/**
 * Bounded-memory sliding-window rate limiter.
 * Throws AppError(429, "RATE_LIMITED") when limit is exceeded.
 */
export function enforceRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
}): void {
  const now = Date.now();
  const cutoff = now - params.windowMs;

  if (buckets.size >= MAX_KEYS && !buckets.has(params.key)) {
    // Evict oldest 10% to keep memory bounded
    let evicted = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      evicted += 1;
      if (evicted >= Math.floor(MAX_KEYS * 0.1)) break;
    }
  }

  const existing = buckets.get(params.key);
  const recent = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (recent.length >= params.limit) {
    buckets.set(params.key, { timestamps: recent });
    throw new AppError(
      params.message ?? "Too many requests. Please slow down and try again.",
      429,
      "RATE_LIMITED"
    );
  }

  recent.push(now);
  buckets.set(params.key, { timestamps: recent });
}
