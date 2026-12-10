/**
 * GET  /api/v1/notes — the user's lab notes.
 * POST /api/v1/notes — save the notes for a lab.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { query } from '../../../lib/db.js';
import { saveNotes } from '../../../lib/repositories/progress.js';
import { saveNotesSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const auth = await requireUser(env, request);

  if (request.method === 'GET') {
    const rows = await query<Record<string, unknown>>(
      env,
      `SELECT n.lab_id, n.hypothesis, n.observations, n.requests, n.payloads, n.endpoints, n.evidence, n.updated_at
         FROM user_notes n WHERE n.user_id = ?`,
      [auth.user.id],
    );
    return json({
      notes: rows.map((r) => ({
        labId: String(r.lab_id),
        hypothesis: String(r.hypothesis ?? ''),
        observations: String(r.observations ?? ''),
        requests: String(r.requests ?? ''),
        payloads: String(r.payloads ?? ''),
        endpoints: String(r.endpoints ?? ''),
        evidence: String(r.evidence ?? ''),
        updatedAt: String(r.updated_at),
      })),
    });
  }

  if (request.method === 'POST') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = saveNotesSchema.safeParse(body);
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

    await saveNotes(env, auth.user.id, parsed.data.labId, parsed.data.notes);
    return json({ labId: parsed.data.labId, notes: parsed.data.notes });
  }

  return error('method_not_allowed', 'Use GET or POST.');
});
