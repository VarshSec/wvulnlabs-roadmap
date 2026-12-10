/**
 * HTTP helpers: JSON responses, error contract, security headers, CORS.
 *
 * The API is same-origin only. `Access-Control-Allow-Origin` is never
 * emitted, so a browser on another origin cannot read any response.
 */

import type { Env } from './db';

/** The single error shape every endpoint returns on failure. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { path: string; message: string }[];
  };
}

export type ErrorCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'payload_too_large'
  | 'unsupported_media_type'
  | 'method_not_allowed'
  | 'server_error';

const STATUS: Record<ErrorCode, number> = {
  validation_failed: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  payload_too_large: 413,
  unsupported_media_type: 415,
  method_not_allowed: 405,
  server_error: 500,
};

/** Security headers applied to every response. */
export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** The context a Pages Function receives. */
export interface RequestContext {
  params?: Record<string, string>;
  waitUntil?: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
}

/**
 * The context object Cloudflare Pages passes to a function handler.
 *
 * Pages uses `({ request, env, params })`, not the Worker's
 * `(request, env, ctx)` — this adapter bridges the two so every handler in
 * this codebase can be written and unit-tested with the Worker-style
 * signature.
 */
export interface PagesContext {
  request: Request;
  env: Env;
  params?: Record<string, string>;
  waitUntil?: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
  next?: (input?: Request | string, init?: RequestInit) => Promise<Response>;
}

/** Build a JSON response with the standard headers. */
export function json(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string | string[]> = {},
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);

  // `Set-Cookie` must be appended one value at a time: passing an array to the
  // Headers constructor joins the values with ", ", which corrupts the
  // cookies.
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  return new Response(JSON.stringify(data), { status, headers });
}

/** Build an error response using the shared contract. */
export function error(
  code: ErrorCode,
  message: string,
  details?: { path: string; message: string }[],
  extraHeaders: Record<string, string | string[]> = {},
): Response {
  const body: ApiErrorBody = { error: { code, message, ...(details ? { details } : {}) } };
  return json(body, STATUS[code], extraHeaders);
}

/** A 204 response. */
export function noContent(): Response {
  return new Response(null, { status: 204, headers: SECURITY_HEADERS });
}

/**
 * Read and parse a JSON request body with a size limit.
 * Throws an `ApiFailure` that the router converts to a proper response.
 */
export async function readJson<T>(request: Request, env: Env, maxBytes?: number): Promise<T> {
  const limit = maxBytes ?? Number(env.MAX_BODY_BYTES ?? 262144);

  const declared = request.headers.get('Content-Length');
  if (declared && Number(declared) > limit) {
    throw new ApiFailure('payload_too_large', `Request body exceeds ${limit} bytes.`);
  }

  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ApiFailure('unsupported_media_type', 'Content-Type must be application/json.');
  }

  const text = await request.text();
  if (text.length > limit) {
    throw new ApiFailure('payload_too_large', `Request body exceeds ${limit} bytes.`);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiFailure('validation_failed', 'Request body is not valid JSON.');
  }
}

/** An error that carries an API error code. */
export class ApiFailure extends Error {
  readonly code: ErrorCode;
  readonly details?: { path: string; message: string }[];

  constructor(code: ErrorCode, message: string, details?: { path: string; message: string }[]) {
    super(message);
    this.name = 'ApiFailure';
    this.code = code;
    this.details = details;
  }
}

/**
 * Wrap a handler so that any thrown `ApiFailure` becomes a proper error
 * response, and any unexpected error becomes a generic 500 that leaks
 * neither stack traces nor SQL text.
 */
/**
 * Wrap a handler so that it can be written with the Worker-style
 * `(request, env, ctx)` signature while still being a valid Pages Function.
 *
 * Cloudflare Pages calls a handler as `({ request, env, params })`; the Workers
 * runtime calls it as `(request, env, ctx)`. Both shapes are accepted so the
 * handlers can be unit-tested directly without a Pages runtime.
 *
 * Any thrown `ApiFailure` becomes a proper error response, and any unexpected
 * error becomes a generic 500 that leaks neither stack traces nor SQL text.
 */
export function handle(
  fn: (request: Request, env: Env, ctx: RequestContext) => Promise<Response>,
) {
  return async (
    first: PagesContext | Request,
    second?: Env,
    third?: RequestContext,
  ): Promise<Response> => {
    const context: PagesContext =
      first instanceof Request
        ? { request: first, env: second as Env, params: third?.params }
        : first;

    const { request, env, params } = context;
    try {
      const res = await fn(request, env, {
        params,
        waitUntil: context.waitUntil,
        passThroughOnException: context.passThroughOnException,
      });
      // Always carry the security headers, even on handler-provided responses.
      const headers = new Headers(res.headers);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    } catch (err) {
      if (err instanceof ApiFailure) {
        return error(err.code, err.message, err.details);
      }
      // Never leak internals. The message is logged server-side, not returned.
      console.error('unhandled API error:', err instanceof Error ? err.message : String(err));
      return error('server_error', 'Something went wrong. Please try again.');
    }
  };
}

/**
 * Enforce a same-origin check for mutations (defence in depth alongside CSRF).
 *
 * The comparison uses the `Host` header when present and falls back to the
 * request URL's host, so the check still works when the runtime does not
 * populate `Host` (as in the test harness).
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('Origin');
  if (!origin) return; // same-origin requests may omit Origin

  const host = request.headers.get('Host') ?? new URL(request.url).host;
  if (!host) return;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiFailure('forbidden', 'Cross-origin request rejected.');
  }

  if (originHost !== host) {
    throw new ApiFailure('forbidden', 'Cross-origin request rejected.');
  }
}
