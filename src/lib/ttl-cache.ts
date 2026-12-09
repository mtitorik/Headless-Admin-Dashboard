/**
 * Bounded in-memory TTL cache with single-flight request deduplication.
 * Safe for aggregate read models on a single Node.js instance; auth & RBAC
 * must always execute before calling `getOrSet`.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_ENTRIES = 100;

const globalForCache = globalThis as unknown as {
  __adminTtlCache?: Map<string, CacheEntry<unknown>>;
  __adminInFlight?: Map<string, Promise<unknown>>;
};

const store =
  globalForCache.__adminTtlCache ?? new Map<string, CacheEntry<unknown>>();
const inFlight =
  globalForCache.__adminInFlight ?? new Map<string, Promise<unknown>>();

if (process.env.NODE_ENV !== "production") {
  globalForCache.__adminTtlCache = store;
  globalForCache.__adminInFlight = inFlight;
}

function setBounded(key: string, value: unknown, ttlMs: number): void {
  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= MAX_ENTRIES) {
    // Evict oldest entry (FIFO / LRU order in Map)
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export async function getOrSetCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  options?: { forceFresh?: boolean }
): Promise<T> {
  const forceFresh = Boolean(options?.forceFresh);
  const now = Date.now();

  if (!forceFresh) {
    const cached = store.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }

    const pending = inFlight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }
  }

  const promise = loader()
    .then((result) => {
      setBounded(key, result, ttlMs);
      return result;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    });

  if (!forceFresh) {
    inFlight.set(key, promise);
  }

  return promise;
}

export function invalidateCache(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
