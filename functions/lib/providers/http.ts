/**
 * Shared HTTP client for the source providers.
 *
 * Implements the timeout, retry and rate-limit rules every provider follows:
 *   - 10 s per request
 *   - at most 3 attempts, exponential backoff 500 ms → 1 s → 2 s
 *   - 4xx is never retried; 429 honours `Retry-After` and aborts the run
 */

import { ProviderError } from './types.js';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [500, 1000, 2000];

/** The result of a fetch. */
export interface FetchOk {
  ok: true;
  status: number;
  body: unknown;
  headers: Headers;
}

/** The result of a failed fetch. */
export interface FetchFail {
  ok: false;
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

/** Fetch with a timeout, bounded retries and rate-limit handling. */
export async function fetchJson(
  url: string,
  options: { headers?: Record<string, string>; accept?: string } = {},
): Promise<FetchOk | FetchFail> {
  let lastFailure: FetchFail = {
    ok: false,
    status: 0,
    code: 'network_error',
    message: 'The request could not be made.',
  };

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, BACKOFF_MS[attempt - 1] ?? 2000));
    }

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Accept: options.accept ?? 'application/json',
          'User-Agent': 'wvlabos-source-sync/1.0',
          ...(options.headers ?? {}),
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      lastFailure = {
        ok: false,
        status: 0,
        code: err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network_error',
        message: err instanceof Error ? err.message : 'The request could not be made.',
      };
      continue;
    }

    if (response.ok) {
      const text = await response.text();
      let body: unknown;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        return {
          ok: false,
          status: response.status,
          code: 'invalid_json',
          message: 'The provider returned a non-JSON response.',
        };
      }
      return { ok: true, status: response.status, body, headers: response.headers };    }

    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;

    lastFailure = {
      ok: false,
      status: response.status,
      code: response.status === 429 ? 'rate_limited' : `http_${response.status}`,
      message: `The provider responded with ${response.status}.`,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    };

    // 4xx (other than 429) will not change on retry.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      return lastFailure;
    }
    // 429 — stop immediately rather than hammering the provider.
    if (response.status === 429) {
      return lastFailure;
    }
  }

  return lastFailure;
}

/** Throw a ProviderError when the fetch failed. */
export function assertOk(result: FetchOk | FetchFail, providerId: string): asserts result is FetchOk {
  if (result.ok) return;
  throw new ProviderError(result.code, `[${providerId}] ${result.message}`);
}
