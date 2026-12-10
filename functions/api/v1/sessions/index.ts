/**
 * POST /api/v1/sessions — start a practice session.
 * GET  /api/v1/sessions — the user's sessions.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { createSession, listSessions } from '../../../lib/repositories/sessions.js';
import { recordEvent } from '../../../lib/repositories/progress.js';
import { startSessionSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const session = await requireUser(env, request);

  if (request.method === 'GET') {
    const sessions = await listSessions(env, session.user.id, 50);
    return json({ sessions });
  }

  if (request.method !== 'POST') return error('method_not_allowed', 'Use GET or POST.');

  assertSameOrigin(request);
  await requireCsrf(env, request, session);

  const body = await readJson<unknown>(request, env);
  const parsed = startSessionSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the submitted values.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const lab = await env.DB.prepare('SELECT id, lab_type FROM labs WHERE id = ? LIMIT 1')
    .bind(parsed.data.labId)
    .first<{ id: string; lab_type: string }>();
  if (!lab) return error('not_found', 'No such lab.');

  const practiceMode =
    parsed.data.practiceMode ??
    (lab.lab_type === 'blind' ? 'blind' : lab.lab_type === 'guided' ? 'guided' : 'intermediate');

  const created = await createSession(
    env,
    session.user.id,
    parsed.data.labId,
    practiceMode,
    parsed.data.startTimer !== false,
  );

  await recordEvent(env, session.user.id, 'started', {
    labId: parsed.data.labId,
    label: 'Session started',
  });

  return json({ session: created }, 201);
});
