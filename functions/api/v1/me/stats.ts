/**
 * GET /api/v1/me/stats — dashboard statistics.
 *
 * Every number is computed from the user's real records and the real
 * catalogue. Nothing is hard-coded and nothing is estimated.
 */

import { requireUser } from '../../../lib/auth.js';
import { cached } from '../../../lib/cache.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { catalogCounts, dashboardStats, type EngineContext } from '../../../lib/engine.js';
import { getCatalogue } from '../../../lib/repositories/catalog.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const session = await requireUser(env, request);
  const [catalog, progress] = await Promise.all([
    cached('catalog', 60_000, () => getCatalogue(env)),
    getProgressSnapshot(env, session.user.id),
  ]);

  const ctx: EngineContext = { catalog, progress };
  const stats = dashboardStats(ctx);
  const counts = catalogCounts(ctx);

  return json({ stats, counts });
});
