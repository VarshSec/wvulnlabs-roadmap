/**
 * Fixed-window rate limiting backed by D1.
 *
 * The counter is keyed by a bucket (usually an IP address and/or an action)
 * and a window start. A request that exceeds the limit is rejected with 429.
 */

import type { Env } from './db';
import { execute, queryOne } from './db';

export interface RateLimitOptions {
  /** Maximum number of requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Consume one unit of the budget for a bucket. */
export async function consume(
  env: Env,
  bucket: string,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / options.windowSeconds) * options.windowSeconds;

  const row = await queryOne<{ count: number }>(
    env,
    'SELECT count FROM rate_limits WHERE bucket = ? AND window_start = ? LIMIT 1',
    [bucket, windowStart],
  );

  const current = row?.count ?? 0;
  if (current >= options.limit) {
    const retryAfter = windowStart + options.windowSeconds - now;
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, retryAfter) };
  }

  await execute(
    env,
    `INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (bucket, window_start) DO UPDATE SET count = count + 1`,
    [bucket, windowStart],
  );

  return { allowed: true, remaining: options.limit - current - 1, retryAfterSeconds: 0 };
}

/** The caller's IP, as seen by Cloudflare. */
export function clientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ??
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

/** Remove expired rate-limit rows. Called opportunistically. */
export async function prune(env: Env): Promise<void> {
  const cutoff = Math.floor(Date.now() / 1000) - 3600;
  await execute(env, 'DELETE FROM rate_limits WHERE window_start < ?', [cutoff]);
}
