/**
 * GET  /api/v1/reviews — due, upcoming and completed reviews.
 * POST /api/v1/reviews — schedule reviews for a vulnerability.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso, query } from '../../../lib/db.js';
import { scheduleReviews } from '../../../lib/engine.js';
import { getCatalogue } from '../../../lib/repositories/catalog.js';
import { cached } from '../../../lib/cache.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const auth = await requireUser(env, request);

  if (request.method === 'GET') {
    const rows = await query<Record<string, unknown>>(
      env,
      `SELECT r.id, r.vulnerability_id, v.name AS vulnerability_name, r.due_date, r.review_type,
              r.lab_id, r.status, r.created_at, r.completed_at
         FROM scheduled_reviews r
         JOIN vulnerabilities v ON v.id = r.vulnerability_id
        WHERE r.user_id = ?
        ORDER BY r.due_date ASC`,
      [auth.user.id],
    );

    const today = new Date().toISOString().slice(0, 10);
    const reviews = rows.map((r) => ({
      id: String(r.id),
      vulnerabilityKey: String(r.vulnerability_id),
      vulnerabilityName: String(r.vulnerability_name ?? ''),
      due: String(r.due_date),
      type: String(r.review_type),
      labId: (r.lab_id as string | null) ?? null,
      status: String(r.status),
      createdAt: String(r.created_at),
      completedAt: (r.completed_at as string | null) ?? null,
      dueNow: String(r.status) === 'scheduled' && String(r.due_date) <= today,
    }));

    return json({
      reviews,
      due: reviews.filter((r) => r.dueNow).length,
      upcoming: reviews.filter((r) => r.status === 'scheduled' && r.due > today).length,
      completed: reviews.filter((r) => r.status === 'completed').length,
    });
  }

  if (request.method === 'POST') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const vk = (body as { vulnerabilityKey?: unknown } | null)?.vulnerabilityKey;
    if (typeof vk !== 'string' || !vk) {
      return error('validation_failed', 'vulnerabilityKey is required.');
    }

    const vuln = await env.DB.prepare('SELECT id FROM vulnerabilities WHERE id = ? LIMIT 1')
      .bind(vk)
      .first<{ id: string }>();
    if (!vuln) return error('not_found', 'No such vulnerability.');

    const [catalog, progress] = await Promise.all([
      cached('catalog', 60_000, () => getCatalogue(env)),
      getProgressSnapshot(env, auth.user.id),
    ]);

    const made = scheduleReviews({ catalog, progress }, vk);
    for (const r of made) {
      await execute(
        env,
        `INSERT INTO scheduled_reviews (id, user_id, vulnerability_id, due_date, review_type, lab_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?)
           ON CONFLICT (id) DO NOTHING`,
        [r.id, auth.user.id, r.vk, r.due, r.type, r.labId, r.createdAt ? new Date(r.createdAt).toISOString() : nowIso()],
      );
    }

    return json({ scheduled: made.length, reviews: made });
  }

  return error('method_not_allowed', 'Use GET or POST.');
});
