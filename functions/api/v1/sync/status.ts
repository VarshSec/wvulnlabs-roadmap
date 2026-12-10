/**
 * GET /api/v1/sync/status — the synchronisation state per provider.
 *
 * When a provider is unavailable the app keeps serving the last stored data
 * and shows the last successful sync time.
 */

import { requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { query } from '../../../lib/db.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  await requireUser(env, request);

  const sources = await query<Record<string, unknown>>(
    env,
    'SELECT id, label, homepage, docs_url, requires_secret FROM sources ORDER BY label',
    [],
  );

  const runs = await query<Record<string, unknown>>(
    env,
    `SELECT id, source_id, mode, status, started_at, finished_at, records_seen, records_written,
            records_skipped, error_code, error_message, triggered_by
       FROM source_sync_runs
      ORDER BY started_at DESC
      LIMIT 200`,
    [],
  );

  const bySource = new Map<string, Record<string, unknown>[]>();
  for (const r of runs) {
    const id = String(r.source_id);
    const list = bySource.get(id) ?? [];
    list.push(r);
    bySource.set(id, list);
  }

  const providers = sources.map((s) => {
    const id = String(s.id);
    const history = bySource.get(id) ?? [];
    const lastSuccess = history.find((h) => h.status === 'success' || h.status === 'partial');
    const lastRun = history[0];
    return {
      id,
      label: String(s.label),
      homepage: (s.homepage as string | null) ?? null,
      docsUrl: (s.docs_url as string | null) ?? null,
      requiresSecret: (s.requires_secret as string | null) ?? null,
      secretConfigured: s.requires_secret ? Boolean(env[s.requires_secret as keyof Env]) : true,
      lastSuccessAt: lastSuccess?.finished_at ?? null,
      lastRunAt: lastRun?.started_at ?? null,
      lastStatus: (lastRun?.status as string | null) ?? null,
      lastError: lastRun?.error_message ? String(lastRun.error_message) : null,
      recordsWritten: Number(lastSuccess?.records_written ?? 0),
      runs: history.slice(0, 5).map((h) => ({
        id: String(h.id),
        mode: String(h.mode),
        status: String(h.status),
        startedAt: String(h.started_at),
        finishedAt: (h.finished_at as string | null) ?? null,
        recordsSeen: Number(h.records_seen ?? 0),
        recordsWritten: Number(h.records_written ?? 0),
        errorCode: (h.error_code as string | null) ?? null,
        errorMessage: (h.error_message as string | null) ?? null,
      })),
    };
  });

  return json({ providers });
});
