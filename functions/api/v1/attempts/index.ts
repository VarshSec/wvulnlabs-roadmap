/**
 * POST /api/v1/attempts — record a practice attempt.
 *
 * Idempotent on `clientAttemptId`: a replayed request returns the original
 * attempt rather than creating a second one.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { recordAttempt } from '../../../lib/repositories/sessions.js';
import { recordEvent, upsertLabProgress } from '../../../lib/repositories/progress.js';
import { attemptSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const auth = await requireUser(env, request);
  assertSameOrigin(request);
  await requireCsrf(env, request, auth);

  const body = await readJson<unknown>(request, env);
  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const d = parsed.data;
  const labRow = d.labId
    ? await env.DB.prepare('SELECT id, vulnerability_id FROM labs WHERE id = ? LIMIT 1')
        .bind(d.labId)
        .first<{ id: string; vulnerability_id: string }>()
    : null;

  const result = await recordAttempt(env, auth.user.id, {
    clientAttemptId: d.clientAttemptId,
    labId: d.labId ?? null,
    vulnerabilityKey: d.vulnerabilityKey ?? labRow?.vulnerability_id ?? null,
    practiceMode: d.practiceMode ?? 'intermediate',
    timeSeconds: d.timeSeconds ?? 0,
    hintsUsed: d.hintsUsed ?? 0,
    score: d.score ?? null,
    notes: d.notes ?? null,
    reflection: d.reflection ?? null,
  });

  if (result.created && d.labId) {
    await upsertLabProgress(env, auth.user.id, d.labId, {
      attempts: 1,
      time: d.timeSeconds ?? 0,
      hints: d.hintsUsed ?? 0,
      score: d.score ?? null,
      bestScore: d.score ?? null,
    });
    await recordEvent(env, auth.user.id, 'activity', {
      labId: d.labId,
      label: `Attempt recorded (${d.practiceMode ?? 'intermediate'})`,
    });
  }

  return json({ attempt: result, created: result.created });
});
