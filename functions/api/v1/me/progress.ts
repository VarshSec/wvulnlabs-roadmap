/**
 * GET /api/v1/me/progress — the signed-in user's full progress snapshot.
 *
 * This is the input the shared engine consumes. It is user-scoped: the id
 * comes from the verified session, never from the request.
 */

import { requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const session = await requireUser(env, request);
  const progress = await getProgressSnapshot(env, session.user.id);
  return json({ progress });
});
