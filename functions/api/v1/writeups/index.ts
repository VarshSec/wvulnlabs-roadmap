/**
 * GET  /api/v1/writeups — the personal knowledge base.
 * POST /api/v1/writeups — create a writeup.
 */

import { randomId, requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso, query } from '../../../lib/db.js';
import { writeupSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const auth = await requireUser(env, request);

  if (request.method === 'GET') {
    const rows = await query<Record<string, unknown>>(
      env,
      `SELECT id, title, vulnerability_id, body_json, tags_json, created_at, updated_at
         FROM writeups WHERE user_id = ? ORDER BY updated_at DESC LIMIT 500`,
      [auth.user.id],
    );
    return json({
      writeups: rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        vulnerabilityKey: (r.vulnerability_id as string | null) ?? null,
        body: safeParse(r.body_json, {} as Record<string, string>),
        tags: safeParse(r.tags_json, [] as string[]),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  }

  if (request.method === 'POST') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = writeupSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    const id = randomId('wu');
    const now = nowIso();
    await execute(
      env,
      `INSERT INTO writeups (id, user_id, title, vulnerability_id, body_json, tags_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        auth.user.id,
        parsed.data.title,
        parsed.data.vulnerabilityKey ?? null,
        JSON.stringify(parsed.data.body ?? {}),
        JSON.stringify(parsed.data.tags ?? []),
        now,
        now,
      ],
    );

    return json({ writeup: { id, ...parsed.data, createdAt: now, updatedAt: now } }, 201);
  }

  return error('method_not_allowed', 'Use GET or POST.');
});

function safeParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
