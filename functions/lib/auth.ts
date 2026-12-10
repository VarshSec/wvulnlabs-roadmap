/**
 * Authentication.
 *
 * A self-contained, Cloudflare-compatible session implementation built on the
 * Workers runtime WebCrypto API. No external identity provider, no dashboard
 * setup, no SaaS dependency.
 *
 *  - Passwords: PBKDF2-HMAC-SHA-256, 210 000 iterations, 16-byte random salt.
 *  - Sessions: 32 random bytes; only SHA-256(token) is stored, so a database
 *    dump yields no usable session token.
 *  - Cookies:  HttpOnly; Secure; SameSite=Lax; Path=/
 *  - CSRF:     double-submit token, verified with a constant-time compare.
 *  - Identity: derived server-side on every request. The client never sends a
 *              user id.
 */

import type { Env } from './db';
import { nowIso, queryOne } from './db';
import { ApiFailure } from './http';

const PBKDF2_ITERATIONS = 210_000;
const PBKDF2_HASH = 'SHA-256';
const KEY_LENGTH_BITS = 256;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SESSION_COOKIE = 'wv_session';
const CSRF_COOKIE = 'csrf';

/** The authenticated identity, derived from a verified session. */
export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
}

/** A random opaque id. */
export function randomId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

/** Random bytes as base64url. */
function randomBase64Url(bytes: number): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = '';
  for (const b of buf) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** SHA-256 of a string, as base64url. */
export async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Constant-time string comparison. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Hash a password with PBKDF2. Returns a self-describing string. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: PBKDF2_HASH },
    key,
    KEY_LENGTH_BITS,
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const saltB64 = btoa(String.fromCharCode(...salt)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltB64}$${hash}`;
}

/** Verify a password against a stored hash. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4) return false;
  const [, iterationsRaw, saltB64, expected] = parts;
  const iterations = Number(iterationsRaw);
  if (!Number.isFinite(iterations) || iterations < 1000) return false;

  const saltB64Norm = (saltB64 ?? '').replace(/-/g, '+').replace(/_/g, '/');
  const salt = Uint8Array.from(atob(saltB64Norm), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: PBKDF2_HASH },
    key,
    KEY_LENGTH_BITS,
  );
  const actual = btoa(String.fromCharCode(...new Uint8Array(bits)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return timingSafeEqual(actual, expected ?? '');
}

/** Password policy. */
export function validatePasswordStrength(password: string): string | null {
  if (password.length < 10) return 'Password must be at least 10 characters.';
  if (password.length > 512) return 'Password must be at most 512 characters.';
  return null;
}

/** Normalise an email address. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Create a user account. */
export async function createUser(
  env: Env,
  email: string,
  password: string,
): Promise<AuthUser> {
  const normalised = normaliseEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalised)) {
    throw new ApiFailure('validation_failed', 'Enter a valid email address.');
  }
  const weak = validatePasswordStrength(password);
  if (weak) throw new ApiFailure('validation_failed', weak);

  const existing = await queryOne<{ id: string }>(env, 'SELECT id FROM users WHERE email = ? LIMIT 1', [
    normalised,
  ]);
  if (existing) throw new ApiFailure('conflict', 'An account with that email already exists.');

  const id = randomId('usr');
  const now = nowIso();
  const hash = await hashPassword(password);

  await env.DB.prepare(
    `INSERT INTO users (id, email, password_hash, created_at, updated_at, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
  )
    .bind(id, normalised, hash, now, now)
    .run();

  await env.DB.prepare(
    `INSERT INTO user_preferences (user_id, updated_at) VALUES (?, ?)`,
  )
    .bind(id, now)
    .run();

  return { id, email: normalised, createdAt: now };
}

/** Verify credentials. Returns the user or null. */
export async function authenticateUser(
  env: Env,
  email: string,
  password: string,
): Promise<AuthUser | null> {
  const row = await queryOne<{
    id: string;
    email: string;
    password_hash: string;
    created_at: string;
    is_active: number;
  }>(env, 'SELECT id, email, password_hash, created_at, is_active FROM users WHERE email = ? LIMIT 1', [
    normaliseEmail(email),
  ]);
  if (!row || row.is_active !== 1) return null;
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return null;
  return { id: row.id, email: row.email, createdAt: row.created_at };
}

/** A freshly minted session token and CSRF token. */
export interface IssuedSession {
  id: string;
  token: string;
  csrfToken: string;
  expiresAt: string;
}

/** Issue a session for a user. */
export async function issueSession(env: Env, userId: string, userAgent: string | null): Promise<IssuedSession> {
  const id = randomId('ses');
  const token = randomBase64Url(32);
  const csrfToken = randomBase64Url(32);
  const tokenHash = await sha256Base64Url(pepper(env, token));
  const csrfHash = await sha256Base64Url(pepper(env, csrfToken));
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_hash, created_at, expires_at, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, userId, tokenHash, csrfHash, new Date(now).toISOString(), expiresAt, userAgent)
    .run();

  return { id, token, csrfToken, expiresAt };
}

/** Revoke a session by token. */
export async function revokeSession(env: Env, token: string): Promise<void> {
  const tokenHash = await sha256Base64Url(pepper(env, token));
  await env.DB.prepare(
    `UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`,
  )
    .bind(nowIso(), tokenHash)
    .run();
}

/** Read a cookie value from a request. */
export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/** Build a `Set-Cookie` header value. */
export function buildCookie(
  name: string,
  value: string,
  options: { maxAge?: number; httpOnly?: boolean; secure?: boolean; sameSite?: string; path?: string } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? '/'}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure !== false) parts.push('Secure');
  parts.push(`SameSite=${options.sameSite ?? 'Lax'}`);
  return parts.join('; ');
}

/** Build the `Set-Cookie` headers for a session and its CSRF token. */
export function sessionCookies(session: IssuedSession, secure: boolean): string[] {
  return [
    buildCookie(SESSION_COOKIE, session.token, {
      maxAge: SESSION_TTL_SECONDS,
      httpOnly: true,
      secure,
    }),
    // The CSRF cookie is deliberately readable by JavaScript: the client
    // echoes it in the X-CSRF-Token header (double-submit).
    buildCookie(CSRF_COOKIE, session.csrfToken, {
      maxAge: SESSION_TTL_SECONDS,
      httpOnly: false,
      secure,
    }),
  ];
}

/** Clear the session cookies. */
export function clearCookies(): string[] {
  return [
    buildCookie(SESSION_COOKIE, '', { maxAge: 0 }),
    buildCookie(CSRF_COOKIE, '', { maxAge: 0 }),
  ];
}

/** The session lookup result. */
export interface SessionLookup {
  user: AuthUser;
  sessionId: string;
  csrfHash: string;
}

/**
 * Resolve the authenticated user from the request cookie.
 * Returns null when there is no valid, unexpired session.
 */
export async function getSessionUser(env: Env, request: Request): Promise<SessionLookup | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;

  const tokenHash = await sha256Base64Url(pepper(env, token));
  const row = await queryOne<{
    id: string;
    user_id: string;
    csrf_hash: string;
    expires_at: string;
    revoked_at: string | null;
    email: string;
    created_at: string;
    is_active: number;
  }>(
    env,
    `SELECT s.id, s.user_id, s.csrf_hash, s.expires_at, s.revoked_at, u.email, u.created_at, u.is_active
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? LIMIT 1`,
    [tokenHash],
  );

  if (!row) return null;
  if (row.revoked_at) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  if (row.is_active !== 1) return null;

  return {
    user: { id: row.user_id, email: row.email, createdAt: row.created_at },
    sessionId: row.id,
    csrfHash: row.csrf_hash,
  };
}

/**
 * Require an authenticated user. Throws `ApiFailure('unauthenticated')`.
 */
export async function requireUser(env: Env, request: Request): Promise<SessionLookup> {
  const session = await getSessionUser(env, request);
  if (!session) throw new ApiFailure('unauthenticated', 'Sign in to continue.');
  return session;
}

/**
 * Verify the CSRF double-submit token for a mutating request.
 *
 * The optional `AUTH_SESSION_PEPPER` binds the stored hash to this
 * deployment, so a CSRF hash copied from another deployment is rejected.
 */
export async function requireCsrf(env: Env, request: Request, session: SessionLookup): Promise<void> {
  const header = request.headers.get('X-CSRF-Token');
  if (!header) throw new ApiFailure('forbidden', 'Missing CSRF token.');

  const headerHash = await sha256Base64Url(pepper(env, header));
  if (!timingSafeEqual(headerHash, session.csrfHash)) {
    throw new ApiFailure('forbidden', 'Invalid CSRF token.');
  }

  // The cookie must also agree — both halves of the double-submit.
  const cookie = readCookie(request, CSRF_COOKIE);
  if (!cookie || !timingSafeEqual(cookie, header)) {
    throw new ApiFailure('forbidden', 'Invalid CSRF token.');
  }
}

/** Mix the optional deployment pepper into a value. */
function pepper(env: Env, value: string): string {
  return env.AUTH_SESSION_PEPPER ? `${value}.${env.AUTH_SESSION_PEPPER}` : value;
}

/** Whether the request came over HTTPS (used to decide the `Secure` flag). */
export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get('X-Forwarded-Proto');
  if (proto) return proto === 'https';
  const url = new URL(request.url);
  return url.protocol === 'https:';
}
