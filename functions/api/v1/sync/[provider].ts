/**
 * POST /api/v1/sync/:provider — trigger a manual synchronisation.
 *
 * The manual trigger is the primary supported mechanism; a scheduled Worker
 * runs the same provider code path (see docs/EXTERNAL_SOURCES.md §5).
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso } from '../../../lib/db.js';
import { consume } from '../../../lib/ratelimit.js';
import { randomId } from '../../../lib/auth.js';
import { syncProvider } from '../../../lib/providers/index.js';

export const onRequest = handle(async (request: Request, env: Env, ctx) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const auth = await requireUser(env, request);
  assertSameOrigin(request);
  await requireCsrf(env, request, auth);

  const providerId = ctx.params?.provider ?? '';
  if (!providerId) return error('validation_failed', 'A provider id is required.');

  const known = ['nvd', 'github', 'owasp', 'portswigger', 'platforms'];
  if (!known.includes(providerId)) {
    return error('not_found', `Unknown provider: ${providerId}`);
  }

  // One run per provider per five minutes.
  const limit = await consume(env, `sync:${providerId}`, { limit: 1, windowSeconds: 300 });
  if (!limit.allowed) {
    return error('rate_limited', 'A synchronisation for this provider is already recent.', undefined, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const body = await readJson<{ mode?: string }>(request, env).catch(() => ({}) as { mode?: string });
  const mode = body.mode === 'full' ? 'full' : 'incremental';

  const runId = randomId('sync');
  await execute(
    env,
    `INSERT INTO source_sync_runs (id, source_id, mode, status, started_at, triggered_by)
     VALUES (?, ?, ?, 'running', ?, ?)`,
    [runId, providerId, mode, nowIso(), auth.user.id],
  );

  const result = await syncProvider(env, providerId, mode);

  await execute(
    env,
    `UPDATE source_sync_runs SET status = ?, finished_at = ?, records_seen = ?, records_written = ?,
            records_skipped = ?, error_code = ?, error_message = ? WHERE id = ?`,
    [
      result.status,
      nowIso(),
      result.recordsSeen,
      result.recordsWritten,
      result.recordsSkipped,
      result.errorCode,
      result.errorMessage,
      runId,
    ],
  );

  return json({
    run: {
      id: runId,
      provider: providerId,
      mode,
      status: result.status,
      recordsSeen: result.recordsSeen,
      recordsWritten: result.recordsWritten,
      recordsSkipped: result.recordsSkipped,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
    },
  });
});
