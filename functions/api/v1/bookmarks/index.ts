/**
 * GET    /api/v1/bookmarks — the user's workbench bookmarks.
 * POST   /api/v1/bookmarks — add a bookmark.
 * DELETE /api/v1/bookmarks?url=… — remove a bookmark.
 *
 * URLs are validated against the scheme allow-list on the server. There is no
 * endpoint that fetches an arbitrary URL.
 */

import { randomId, requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso, query } from '../../../lib/db.js';
import { safeExternalUrl } from '../../../../shared/validation/url.js';
import { bookmarkSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const auth = await requireUser(env, request);

  if (request.method === 'GET') {
    const rows = await query<Record<string, unknown>>(
      env,
      'SELECT url, title, category, created_at FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC',
      [auth.user.id],
    );
    return json({
      bookmarks: rows.map((r) => ({
        url: String(r.url),
        title: String(r.title),
        category: String(r.category ?? 'LEARNING'),
        createdAt: String(r.created_at),
      })),
    });
  }

  if (request.method === 'POST') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = bookmarkSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    const safe = safeExternalUrl(parsed.data.url);
    if (!safe) {
      return error('validation_failed', 'Only http and https URLs can be bookmarked.');
    }

    await execute(
      env,
      `INSERT INTO bookmarks (id, user_id, url, title, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, url) DO UPDATE SET title = excluded.title, category = excluded.category`,
      [
        randomId('bm'),
        auth.user.id,
        safe,
        parsed.data.title,
        parsed.data.category ?? 'LEARNING',
        nowIso(),
      ],
    );

    return json({ url: safe, title: parsed.data.title, category: parsed.data.category ?? 'LEARNING' });
  }

  if (request.method === 'DELETE') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const url = new URL(request.url).searchParams.get('url');
    if (!url) return error('validation_failed', 'A url query parameter is required.');

    const safe = safeExternalUrl(url);
    if (!safe) return error('validation_failed', 'Only http and https URLs can be removed.');

    await execute(env, 'DELETE FROM bookmarks WHERE user_id = ? AND url = ?', [auth.user.id, safe]);
    return json({ ok: true, url: safe });
  }

  return error('method_not_allowed', 'Use GET, POST or DELETE.');
});
