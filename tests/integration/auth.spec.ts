/**
 * Authentication integration tests.
 *
 * These run against a real D1 database inside the Workers runtime.
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as register } from '../../functions/api/v1/auth/register.js';
import { onRequest as login } from '../../functions/api/v1/auth/login.js';
import { onRequest as logout } from '../../functions/api/v1/auth/logout.js';
import { onRequest as session } from '../../functions/api/v1/auth/session.js';
import { onRequest as progress } from '../../functions/api/v1/me/progress.js';
import {
  apiRequest,
  applySchema,
  cookieHeader,
  csrfFrom,
  ctx,
  json,
  resetUserData,
  seedFixtureCatalogue,
  sessionFrom,
  testEnv,
} from './helpers.js';

beforeAll(async () => {
  await applySchema();
  await seedFixtureCatalogue();
});

beforeEach(async () => {
  await resetUserData();
});

describe('registration', () => {
  it('creates an account and issues a session cookie', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    expect(res.status).toBe(201);
    const body = await json<{ user: { id: string; email: string } }>(res);
    expect(body.user.email).toBe('a@b.co');
    expect(sessionFrom(res)).not.toBe('');
  });

  it('sets the session cookie as HttpOnly, Secure and SameSite=Lax', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const cookies = res.headers.getSetCookie();
    const sessionCookie = cookies.find((c) => c.startsWith('wv_session='))!;
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('Secure');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(sessionCookie).toContain('Path=/');
  });

  it('sets the CSRF cookie as readable (not HttpOnly) so the client can echo it', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const csrfCookie = res.headers.getSetCookie().find((c) => c.startsWith('csrf='))!;
    expect(csrfCookie).not.toContain('HttpOnly');
    expect(csrfFrom(res)).not.toBe('');
  });

  it('rejects a duplicate email', async () => {
    await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    expect(res.status).toBe(409);
  });

  it('rejects a weak password', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'short' } }), testEnv(), ctx());
    expect(res.status).toBe(400);
    const body = await json<{ error: { code: string } }>(res);
    expect(body.error.code).toBe('validation_failed');
  });

  it('rejects a malformed email', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'nope', password: 'longenough1' } }), testEnv(), ctx());
    expect(res.status).toBe(400);
  });

  it('never returns the password hash', async () => {
    const res = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const text = await res.text();
    expect(text).not.toContain('password_hash');
    expect(text).not.toContain('pbkdf2');
  });
});

describe('sign in', () => {
  it('issues a session for correct credentials', async () => {
    await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await login(apiRequest('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    expect(res.status).toBe(200);
    expect(sessionFrom(res)).not.toBe('');
  });

  it('gives the same error for a wrong password and an unknown account', async () => {
    await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const wrongPassword = await login(apiRequest('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'wrongwrongwrong' } }), testEnv(), ctx());
    const unknownUser = await login(apiRequest('/auth/login', { method: 'POST', body: { email: 'nobody@b.co', password: 'longenough1' } }), testEnv(), ctx());
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect((await wrongPassword.text()).replace(/[^a-z ]/gi, '')).toBe(
      (await unknownUser.text()).replace(/[^a-z ]/gi, ''),
    );
  });
});

describe('session', () => {
  it('returns the user for a valid session cookie', async () => {
    const reg = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await session(apiRequest('/auth/session', { cookie: cookieHeader(reg) }), testEnv(), ctx());
    expect(res.status).toBe(200);
    const body = await json<{ user: { email: string } | null }>(res);
    expect(body.user?.email).toBe('a@b.co');
  });

  it('returns a null user with no cookie', async () => {
    const res = await session(apiRequest('/auth/session'), testEnv(), ctx());
    expect(res.status).toBe(200);
    const body = await json<{ user: unknown }>(res);
    expect(body.user).toBeNull();
  });

  it('rejects a tampered session token', async () => {
    await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await session(apiRequest('/auth/session', { cookie: 'wv_session=tampered' }), testEnv(), ctx());
    const body = await json<{ user: unknown }>(res);
    expect(body.user).toBeNull();
  });

  it('stores only the hash of the session token, never the token', async () => {
    const reg = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const token = sessionFrom(reg);
    const row = await testEnv().DB.prepare('SELECT token_hash FROM sessions LIMIT 1').first<{ token_hash: string }>();
    expect(row).not.toBeNull();
    expect(row!.token_hash).not.toBe(token);
  });
});

describe('protected routes', () => {
  it('rejects an unauthenticated request', async () => {
    const res = await progress(apiRequest('/me/progress'), testEnv(), ctx());
    expect(res.status).toBe(401);
    const body = await json<{ error: { code: string } }>(res);
    expect(body.error.code).toBe('unauthenticated');
  });

  it('accepts an authenticated request', async () => {
    const reg = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await progress(apiRequest('/me/progress', { cookie: cookieHeader(reg) }), testEnv(), ctx());
    expect(res.status).toBe(200);
  });
});

describe('sign out', () => {
  it('revokes the session server-side', async () => {
    const reg = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const cookies = cookieHeader(reg);
    const res = await logout(apiRequest('/auth/logout', { method: 'POST', cookie: cookies }), testEnv(), ctx());
    expect(res.status).toBe(200);

    const after = await session(apiRequest('/auth/session', { cookie: cookies }), testEnv(), ctx());
    const body = await json<{ user: unknown }>(after);
    expect(body.user).toBeNull();
  });

  it('clears the cookies', async () => {
    const reg = await register(apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }), testEnv(), ctx());
    const res = await logout(apiRequest('/auth/logout', { method: 'POST', cookie: cookieHeader(reg) }), testEnv(), ctx());
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith('wv_session=') && c.includes('Max-Age=0'))).toBe(true);
  });
});

describe('security headers', () => {
  it('are applied to every response', async () => {
    const res = await session(apiRequest('/auth/session'), testEnv(), ctx());
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Referrer-Policy')).toBeTruthy();
  });

  it('never emits a CORS allow-origin header', async () => {
    const res = await session(apiRequest('/auth/session'), testEnv(), ctx());
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
