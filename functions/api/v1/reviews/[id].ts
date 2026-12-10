/**
 * POST /api/v1/reviews/:id — complete or skip a review.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso } from '../../../lib/db.js';
import { reviewActionSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env, ctx) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const auth = await requireUser(env, request);
  assertSameOrigin(request);
  await requireCsrf(env, request, auth);

  const id = ctx.params?.id ?? '';
  if (!id) return error('validation_failed', 'A review id is required.');

  const body = await readJson<unknown>(request, env);
  const parsed = reviewActionSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const row = await env.DB.prepare(
    'SELECT id, vulnerability_id, status FROM scheduled_reviews WHERE id = ? AND user_id = ? LIMIT 1',
  )
    .bind(id, auth.user.id)
    .first<{ id: string; vulnerability_id: string; status: string }>();
  if (!row) return error('not_found', 'No such review.');

  const action = parsed.data.action ?? 'complete';
  await execute(
    env,
    'UPDATE scheduled_reviews SET status = ?, completed_at = ? WHERE id = ? AND user_id = ?',
    [action === 'skip' ? 'skipped' : 'completed', action === 'skip' ? null : nowIso(), id, auth.user.id],
  );

  await execute(
    env,
    `INSERT INTO activity_events (id, user_id, seq, event_type, vulnerability_id, label, created_at)
     SELECT ?, ?, COALESCE(MAX(seq), -1) + 1, ?, ?, ?, ? FROM activity_events WHERE user_id = ?`,
    [
      `evt_${auth.user.id}_${Date.now()}`,
      auth.user.id,
      action === 'skip' ? 'review_skipped' : 'review_done',
      row.vulnerability_id,
      `Review ${action}`,
      nowIso(),
      auth.user.id,
    ],
  );

  return json({ id, status: action === 'skip' ? 'skipped' : 'completed' });
});
