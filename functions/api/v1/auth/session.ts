/**
 * GET /api/v1/auth/session — the current identity.
 *
 * Returns 200 with `{ user: null }` when there is no valid session so the
 * client can render an explicit signed-out state.
 */

import { getSessionUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db';
import { handle, json } from '../../../lib/http.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const session = await getSessionUser(env, request);
  if (!session) return json({ user: null }, 200);

  return json({
    user: {
      id: session.user.id,
      email: session.user.email,
      createdAt: session.user.createdAt,
    },
  });
});
