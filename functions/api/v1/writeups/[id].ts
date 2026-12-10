/**
 * PATCH  /api/v1/writeups/:id — update a writeup.
 * DELETE /api/v1/writeups/:id — delete a writeup.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso } from '../../../lib/db.js';
import { writeupUpdateSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env, ctx) => {
  const auth = await requireUser(env, request);
  const id = ctx.params?.id ?? '';
  if (!id) return error('validation_failed', 'A writeup id is required.');

  // Ownership check: the writeup must belong to this user.
  const existing = await env.DB.prepare(
    'SELECT id, title, vulnerability_id, body_json, tags_json FROM writeups WHERE id = ? AND user_id = ? LIMIT 1',
  )
    .bind(id, auth.user.id)
    .first<{
      id: string;
      title: string;
      vulnerability_id: string | null;
      body_json: string;
      tags_json: string;
    }>();
  if (!existing) return error('not_found', 'No such writeup.');

  if (request.method === 'DELETE') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);
    await execute(env, 'DELETE FROM writeups WHERE id = ? AND user_id = ?', [id, auth.user.id]);
    return json({ ok: true, id });
  }

  if (request.method === 'PATCH') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = writeupUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    await execute(
      env,
      `UPDATE writeups SET
         title = COALESCE(?, title),
         vulnerability_id = CASE WHEN ? THEN ? ELSE vulnerability_id END,
         body_json = COALESCE(?, body_json),
         tags_json = COALESCE(?, tags_json),
         updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        parsed.data.title ?? null,
        parsed.data.vulnerabilityKey === undefined ? 0 : 1,
        parsed.data.vulnerabilityKey ?? null,
        parsed.data.body ? JSON.stringify(parsed.data.body) : null,
        parsed.data.tags ? JSON.stringify(parsed.data.tags) : null,
        nowIso(),
        id,
        auth.user.id,
      ],
    );

    return json({ id, ok: true });
  }

  return error('method_not_allowed', 'Use PATCH or DELETE.');
});
