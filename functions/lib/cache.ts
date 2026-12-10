/**
 * A tiny in-isolate TTL cache.
 *
 * The catalogue is shared and read-mostly, so serving it from the isolate's
 * memory avoids re-reading 700+ rows on every dashboard request. Each isolate
 * keeps its own copy, which is fine: the catalogue is identical everywhere.
 */

interface Entry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, Entry<unknown>>();

/** Read a cached value, or compute and store it. */
export async function cached<T>(key: string, ttlMs: number, compute: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) return hit.value as T;

  const value = await compute();
  store.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

/** Drop a cached value. */
export function invalidate(key: string): void {
  store.delete(key);
}

/** Drop every cached value. */
export function invalidateAll(): void {
  store.clear();
}
