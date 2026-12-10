/**
 * POST /api/v1/hints — record a hint usage.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { recordHint } from '../../../lib/repositories/progress.js';
import { hintSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const auth = await requireUser(env, request);
  assertSameOrigin(request);
  await requireCsrf(env, request, auth);

  const body = await readJson<unknown>(request, env);
  const parsed = hintSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const lab = await env.DB.prepare('SELECT id FROM labs WHERE id = ? LIMIT 1')
    .bind(parsed.data.labId)
    .first<{ id: string }>();
  if (!lab) return error('not_found', 'No such lab.');

  const hintsUsed = await recordHint(
    env,
    auth.user.id,
    parsed.data.labId,
    parsed.data.index,
    parsed.data.label,
  );

  if (parsed.data.sessionId) {
    await env.DB.prepare(
      'UPDATE practice_sessions SET hints_used = hints_used + 1 WHERE id = ? AND user_id = ?',
    )
      .bind(parsed.data.sessionId, auth.user.id)
      .run();
  }

  return json({ hintsUsed });
});
