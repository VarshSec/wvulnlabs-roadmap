/**
 * POST /api/v1/auth/login — exchange credentials for a session cookie.
 */

import { authenticateUser, issueSession, isSecureRequest, sessionCookies } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db';
import { execute, nowIso } from '../../../lib/db.js';
import { handle, json, readJson, error } from '../../../lib/http.js';
import { consume, clientIp } from '../../../lib/ratelimit.js';
import { loginSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const ip = clientIp(request);
  const attempts = Number(env.AUTH_LOGIN_LIMIT ?? 10);
  const limit = await consume(env, `login:${ip}`, { limit: attempts, windowSeconds: 300 });
  if (!limit.allowed) {
    return error('rate_limited', 'Too many sign-in attempts. Try again shortly.', undefined, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const body = await readJson<unknown>(request, env);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const user = await authenticateUser(env, parsed.data.email, parsed.data.password);
  if (!user) {
    // The same message for both failure modes, so the endpoint does not reveal
    // whether an account exists.
    return error('unauthenticated', 'Email or password is incorrect.');
  }

  const session = await issueSession(env, user.id, request.headers.get('User-Agent'));
  await execute(env, 'UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?', [
    nowIso(),
    nowIso(),
    user.id,
  ]);

  return json(
    { user: { id: user.id, email: user.email, createdAt: user.createdAt } },
    200,
    { 'Set-Cookie': sessionCookies(session, isSecureRequest(request)) },
  );
});

