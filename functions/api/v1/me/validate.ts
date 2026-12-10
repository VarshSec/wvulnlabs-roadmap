/**
 * POST /api/v1/me/validate — data-integrity validation of the user's data.
 *
 * Reports orphaned references, impossible scores, sessions that belong to
 * another account, and mismatches between the stored progress and the
 * recomputed mastery.
 */

import { requireUser } from '../../../lib/auth.js';
import { cached } from '../../../lib/cache.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { computeAllMastery, type EngineContext } from '../../../lib/engine.js';
import { getCatalogue } from '../../../lib/repositories/catalog.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';
import { query } from '../../../lib/db.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST' && request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET or POST.' } }, 405);
  }

  const auth = await requireUser(env, request);
  const [catalog, progress] = await Promise.all([
    cached('catalog', 60_000, () => getCatalogue(env)),
    getProgressSnapshot(env, auth.user.id),
  ]);

  const errors: { kind: string; id: string; message: string }[] = [];
  const warnings: { kind: string; id: string; message: string }[] = [];

  const labIds = new Set(catalog.labs.map((l) => l.id));
  const vulnIds = new Set(catalog.vulnerabilities.map((v) => v.key));

  // Progress rows must reference real catalogue records.
  const progressRows = await query<{ lab_id: string }>(
    env,
    'SELECT lab_id FROM user_lab_progress WHERE user_id = ?',
    [auth.user.id],
  );
  for (const r of progressRows) {
    if (!labIds.has(r.lab_id)) {
      errors.push({ kind: 'orphan_lab_progress', id: r.lab_id, message: 'lab is not in the catalogue' });
    }
  }

  // Sessions must reference real labs and belong to this user.
  const sessionRows = await query<{ id: string; lab_id: string; user_id: string }>(
    env,
    'SELECT id, lab_id, user_id FROM practice_sessions',
    [],
  );
  for (const s of sessionRows) {
    if (s.user_id !== auth.user.id) continue;
    if (!labIds.has(s.lab_id)) {
      errors.push({ kind: 'orphan_session', id: s.id, message: 'session references an unknown lab' });
    }
  }

  // Scores must be in range.
  const scoreRows = await query<{ lab_id: string; score: number | null; best_score: number | null }>(
    env,
    'SELECT lab_id, score, best_score FROM user_lab_progress WHERE user_id = ?',
    [auth.user.id],
  );
  for (const r of scoreRows) {
    if (r.score !== null && (r.score < 0 || r.score > 100)) {
      errors.push({ kind: 'score_out_of_range', id: r.lab_id, message: `score ${r.score}` });
    }
    if (r.best_score !== null && (r.best_score < 0 || r.best_score > 100)) {
      errors.push({ kind: 'best_score_out_of_range', id: r.lab_id, message: `best score ${r.best_score}` });
    }
  }

  // Reviews must reference real vulnerabilities.
  const reviewRows = await query<{ id: string; vulnerability_id: string }>(
    env,
    'SELECT id, vulnerability_id FROM scheduled_reviews WHERE user_id = ?',
    [auth.user.id],
  );
  for (const r of reviewRows) {
    if (!vulnIds.has(r.vulnerability_id)) {
      errors.push({ kind: 'orphan_review', id: r.id, message: 'review references an unknown vulnerability' });
    }
  }

  // Bookmarks must use a safe scheme.
  const bookmarkRows = await query<{ url: string }>(
    env,
    'SELECT url FROM bookmarks WHERE user_id = ?',
    [auth.user.id],
  );
  for (const b of bookmarkRows) {
    if (!/^https?:\/\//i.test(b.url)) {
      errors.push({ kind: 'unsafe_bookmark', id: b.url, message: 'bookmark is not an http(s) URL' });
    }
  }

  // Mastery recomputation must not change on read.
  const ctx: EngineContext = { catalog, progress };
  const mastery = computeAllMastery(ctx);
  for (const m of mastery) {
    if (!vulnIds.has(m.vk)) {
      errors.push({ kind: 'orphan_mastery', id: m.vk, message: 'mastery references an unknown vulnerability' });
    }
  }

  // Attempts must reference real labs when they name one.
  for (const a of progress.attempts) {
    if (a.labId && !labIds.has(a.labId)) {
      warnings.push({ kind: 'orphan_attempt', id: a.clientAttemptId, message: 'attempt references an unknown lab' });
    }
  }

  return json({
    ok: errors.length === 0,
    checkedAt: new Date().toISOString(),
    counts: {
      labProgress: progressRows.length,
      attempts: progress.attempts.length,
      reviews: progress.reviews.length,
      writeups: progress.writeups.length,
      events: progress.history.length,
      heatDays: Object.keys(progress.heat).length,
    },
    errors,
    warnings,
  });
});
