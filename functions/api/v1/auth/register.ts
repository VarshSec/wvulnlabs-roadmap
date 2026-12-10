/**
 * POST /api/v1/auth/register — create an account.
 *
 * The first account created on a deployment claims it. Deployments that want
 * more accounts simply allow more registrations; the limit is enforced by
 * the account count, not by a hard-coded value.
 */

import { createUser, issueSession, isSecureRequest, sessionCookies } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db';
import { handle, json, readJson, error } from '../../../lib/http.js';
import { consume, clientIp } from '../../../lib/ratelimit.js';
import { registerSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const ip = clientIp(request);
  const perHour = Number(env.AUTH_REGISTER_LIMIT ?? 5);
  const limit = await consume(env, `register:${ip}`, { limit: perHour, windowSeconds: 3600 });
  if (!limit.allowed) {
    return error('rate_limited', 'Too many registration attempts. Try again later.', undefined, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const body = await readJson<unknown>(request, env);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const user = await createUser(env, parsed.data.email, parsed.data.password);
  const session = await issueSession(env, user.id, request.headers.get('User-Agent'));

  return json(
    { user: { id: user.id, email: user.email, createdAt: user.createdAt } },
    201,
    { 'Set-Cookie': sessionCookies(session, isSecureRequest(request)) },
  );
});

