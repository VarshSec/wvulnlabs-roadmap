/**
 * GET  /api/v1/queue — the user's practice queue.
 *
 * The queue is derived from the user's progress: unsolved labs that match the
 * engine's ranking, plus the labs they have already solved, so a returning
 * user sees their history at the bottom.
 */

import { requireUser } from '../../../lib/auth.js';
import { cached } from '../../../lib/cache.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { getCatalogue } from '../../../lib/repositories/catalog.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';
import { buildQueue } from '../../../lib/engine.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const auth = await requireUser(env, request);
  const [catalog, progress] = await Promise.all([
    cached('catalog', 60_000, () => getCatalogue(env)),
    getProgressSnapshot(env, auth.user.id),
  ]);

  const ranked = buildQueue({ catalog, progress }, 20);
  const solved = Object.entries(progress.labs)
    .filter(([, p]) => p.status === 'solved')
    .map(([labId]) => catalog.labs.find((l) => l.id === labId))
    .filter((l): l is NonNullable<typeof l> => !!l);

  return json({
    queue: ranked.slice(0, 20).map((r) => ({
      lab: r.lab,
      score: r.score,
      reasons: r.reasons,
      recommendedDifficulty: r.recommendedDifficulty,
      practiceType: r.practiceType,
    })),
    solved: solved.map((l) => ({ id: l.id, title: l.title, score: progress.labs[l.id]?.score ?? null })),
  });
});
