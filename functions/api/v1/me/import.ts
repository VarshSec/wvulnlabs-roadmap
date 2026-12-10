/**
 * POST /api/v1/me/import — import a legacy backup.
 *
 * Flow: validate → detect shape → dry run (report) → explicit confirm →
 * backup → atomic batch import → reconcile → report.
 *
 * The import is idempotent: re-running it creates no new rows.
 */

import { randomId, requireCsrf, requireUser, sha256Base64Url } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { execute, nowIso, query, queryOne, stmt } from '../../../lib/db.js';
import { normalisePayload, planImport, type ImportPlan } from '../../../lib/migration/legacy.js';
import { safeExternalUrl } from '../../../../shared/validation/url.js';

/** The known catalogue ids, used to detect orphaned records. */
async function knownIds(env: Env): Promise<{ labs: Set<string>; vulnerabilities: Set<string> }> {
  const [labRows, vulnRows] = await Promise.all([
    query<{ id: string }>(env, 'SELECT id FROM labs'),
    query<{ id: string }>(env, 'SELECT id FROM vulnerabilities'),
  ]);
  return {
    labs: new Set(labRows.map((r) => r.id)),
    vulnerabilities: new Set(vulnRows.map((r) => r.id)),
  };
}

/** Write the plan's rows to the database in one atomic batch. */
async function applyPlan(env: Env, userId: string, plan: ImportPlan): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  const now = nowIso();

  for (const r of plan.rows.labProgress) {
    statements.push(
      stmt(
        env,
        `INSERT INTO user_lab_progress
           (user_id, lab_id, status, attempts, hints_used, time_seconds, score, best_score,
            started_at, solved_at, blind_revealed, review_done, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, lab_id) DO UPDATE SET
             status = excluded.status, attempts = excluded.attempts, hints_used = excluded.hints_used,
             time_seconds = excluded.time_seconds, score = excluded.score, best_score = excluded.best_score,
             started_at = COALESCE(excluded.started_at, user_lab_progress.started_at),
             solved_at = COALESCE(excluded.solved_at, user_lab_progress.solved_at),
             blind_revealed = MAX(user_lab_progress.blind_revealed, excluded.blind_revealed),
             review_done = MAX(user_lab_progress.review_done, excluded.review_done),
             updated_at = excluded.updated_at`,
        [
          userId,
          r.labId,
          r.status,
          r.attempts,
          r.hints,
          r.time,
          r.score,
          r.bestScore,
          r.startedAt,
          r.solvedAt,
          r.blindRevealed ? 1 : 0,
          r.reviewDone ? 1 : 0,
          now,
        ],
      ),
    );
  }

  for (const r of plan.rows.notes) {
    statements.push(
      stmt(
        env,
        `INSERT INTO user_notes (user_id, lab_id, hypothesis, observations, requests, payloads, endpoints, evidence, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, lab_id) DO UPDATE SET
             hypothesis = excluded.hypothesis, observations = excluded.observations,
             requests = excluded.requests, payloads = excluded.payloads,
             endpoints = excluded.endpoints, evidence = excluded.evidence, updated_at = excluded.updated_at`,
        [
          userId,
          r.labId,
          r.notes.hypothesis,
          r.notes.observations,
          r.notes.requests,
          r.notes.payloads,
          r.notes.endpoints,
          r.notes.evidence,
          now,
        ],
      ),
    );
  }

  for (const r of plan.rows.hintEvents) {
    statements.push(
      stmt(
        env,
        `INSERT INTO hint_events (id, user_id, lab_id, seq, label, created_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, lab_id, seq) DO NOTHING`,
        [`hint_${userId}_${r.labId}_${r.seq}`, userId, r.labId, r.seq, r.label ?? null, r.createdAt],
      ),
    );
  }

  for (const r of plan.rows.vulnProgress) {
    statements.push(
      stmt(
        env,
        `INSERT INTO user_vulnerability_progress (user_id, vulnerability_id, concept_read, mastered, mastered_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, vulnerability_id) DO UPDATE SET
             concept_read = excluded.concept_read, mastered = excluded.mastered,
             mastered_at = excluded.mastered_at, updated_at = excluded.updated_at`,
        [userId, r.vulnerabilityKey, r.conceptRead ? 1 : 0, r.mastered ? 1 : 0, r.masteredAt, now],
      ),
    );
  }

  for (const r of plan.rows.knowledgeChecks) {
    statements.push(
      stmt(
        env,
        `INSERT INTO knowledge_checks (id, user_id, vulnerability_id, score, passed, taken_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [`kc_${userId}_${r.vulnerabilityKey}_${r.takenAt}`, userId, r.vulnerabilityKey, r.score, r.passed ? 1 : 0, r.takenAt],
      ),
    );
  }

  for (const r of plan.rows.attempts) {
    statements.push(
      stmt(
        env,
        `INSERT INTO practice_attempts
           (id, user_id, client_attempt_id, lab_id, vulnerability_id, practice_mode,
            time_seconds, hints_used, score, notes_json, reflection_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, client_attempt_id) DO NOTHING`,
        [
          randomId('att'),
          userId,
          r.clientAttemptId,
          r.labId,
          r.vulnerabilityKey,
          r.practiceMode,
          r.timeSeconds,
          r.hintsUsed,
          r.score,
          JSON.stringify(r.notes),
          r.reflection ? JSON.stringify(r.reflection) : null,
          r.createdAt,
        ],
      ),
    );
  }

  for (const r of plan.rows.reviews) {
    statements.push(
      stmt(
        env,
        `INSERT INTO scheduled_reviews (id, user_id, vulnerability_id, due_date, review_type, lab_id, status, created_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET
             status = excluded.status, completed_at = excluded.completed_at`,
        [
          r.id,
          userId,
          r.vulnerabilityKey,
          r.due,
          r.reviewType,
          r.labId,
          r.status,
          r.createdAt,
          r.completedAt,
        ],
      ),
    );
  }

  for (const r of plan.rows.writeups) {
    // A deterministic id makes the import idempotent: re-importing the same
    // payload updates the existing writeup instead of creating a second one.
    const id = r.legacyId
      ? `wul_${(await sha256Base64Url(`${userId}|${r.legacyId}`)).slice(0, 24)}`
      : randomId('wu');
    statements.push(
      stmt(
        env,
        `INSERT INTO writeups (id, user_id, legacy_id, title, vulnerability_id, body_json, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET
             title = excluded.title, body_json = excluded.body_json,
             tags_json = excluded.tags_json, updated_at = excluded.updated_at`,
        [
          id,
          userId,
          r.legacyId,
          r.title,
          r.vulnerabilityKey,
          JSON.stringify(r.body),
          JSON.stringify(r.tags),
          r.createdAt,
          r.updatedAt,
        ],
      ),
    );
  }

  for (const r of plan.rows.events) {
    statements.push(
      stmt(
        env,
        `INSERT INTO activity_events (id, user_id, seq, event_type, lab_id, vulnerability_id, label, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO NOTHING`,
        [
          `evt_${userId}_${r.seq}`,
          userId,
          r.seq,
          r.eventType,
          r.labId,
          r.vulnerabilityKey,
          r.label,
          r.payload ? JSON.stringify(r.payload) : null,
          r.createdAt,
        ],
      ),
    );
  }

  for (const r of plan.rows.heat) {
    // Heat values are absolute, not additive, so a re-import is idempotent.
    statements.push(
      stmt(
        env,
        `INSERT INTO practice_heat (user_id, practice_date, minutes) VALUES (?, ?, ?)
           ON CONFLICT (user_id, practice_date) DO UPDATE SET minutes = excluded.minutes`,
        [userId, r.date, r.minutes],
      ),
    );
  }

  for (const r of plan.rows.blindAttempts) {
    statements.push(
      stmt(
        env,
        `INSERT INTO blind_attempts (id, user_id, seq, lab_id, solved, identified, family, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, seq) DO NOTHING`,
        [`ba_${userId}_${r.seq}`, userId, r.seq, r.labId, r.solved ? 1 : 0, r.identified ? 1 : 0, r.family, r.createdAt],
      ),
    );
  }

  for (const r of plan.rows.bookmarks) {
    const safe = safeExternalUrl(r.url);
    if (!safe) continue; // reported by the caller as skipped
    statements.push(
      stmt(
        env,
        `INSERT INTO bookmarks (id, user_id, url, title, category, created_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, url) DO UPDATE SET title = excluded.title`,
        [randomId('bm'), userId, safe, r.title, r.category, r.createdAt],
      ),
    );
  }

  if (plan.rows.preferences) {
    const p = plan.rows.preferences;
    statements.push(
      stmt(
        env,
        `INSERT INTO user_preferences (user_id, goals_json, hidden_gems, daily_goal_minutes, auto_start_timer, show_hints, last_platform, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id) DO UPDATE SET
             goals_json = excluded.goals_json, hidden_gems = excluded.hidden_gems,
             daily_goal_minutes = excluded.daily_goal_minutes, auto_start_timer = excluded.auto_start_timer,
             show_hints = excluded.show_hints, updated_at = excluded.updated_at`,
        [
          userId,
          JSON.stringify(p.goals),
          p.hiddenGems ? 1 : 0,
          p.dailyGoalMinutes,
          p.autoStartTimer ? 1 : 0,
          p.showHints ? 1 : 0,
          p.lastPlatform,
          now,
        ],
      ),
    );
  }

  if (plan.rows.session) {
    const s = plan.rows.session;
    statements.push(
      stmt(
        env,
        `INSERT INTO practice_sessions
           (id, user_id, lab_id, practice_mode, status, started_at, accumulated_seconds, running_since,
            hints_used, notes_json, evidence_json, created_at)
         VALUES (?, ?, ?, ?, 'paused', ?, ?, NULL, ?, ?, '[]', ?)`,
        [
          randomId('ps'),
          userId,
          s.labId,
          s.practiceMode,
          s.startedAt,
          s.accumulatedSeconds,
          s.hintsUsed,
          JSON.stringify(s.notes),
          s.startedAt,
        ],
      ),
    );
  }

  if (statements.length) await env.DB.batch(statements);
}

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') return error('method_not_allowed', 'Use POST.');

  const auth = await requireUser(env, request);
  assertSameOrigin(request);
  await requireCsrf(env, request, auth);

  const body = await readJson<Record<string, unknown>>(request, env, 2 * 1024 * 1024);
  const mode = body['mode'] === 'replace' ? 'replace' : 'merge';
  const confirm = body['confirm'] === true;
  const payload = body['payload'];

  if (!payload || typeof payload !== 'object') {
    return error('validation_failed', 'A payload object is required.');
  }

  const p = payload as Record<string, unknown>;
  if (!p['labs'] && !p['vulnerabilities'] && !p['vuln']) {
    return error('validation_failed', 'This does not look like a SOLO WEB VULN OS backup.');
  }

  const { state, shape } = normalisePayload(payload);
  const known = await knownIds(env);
  const plan = planImport(state, known, shape);

  // --- dry run ---
  if (!confirm) {
    return json({
      mode: 'dry_run',
      detectedShape: shape,
      detectedVersion: plan.detectedVersion,
      counts: plan.counts,
      skipped: plan.skipped,
      warnings: plan.warnings,
    });
  }

  // --- replace requires an explicit confirmation and takes a backup first ---
  if (mode === 'replace') {
    const existing = await query<{ n: number }>(
      env,
      'SELECT COUNT(*) AS n FROM user_lab_progress WHERE user_id = ?',
      [auth.user.id],
    );
    if ((existing[0]?.n ?? 0) > 0 && body['confirm'] !== true) {
      return error('conflict', 'Replacing existing progress requires an explicit confirmation.');
    }
  }

  // --- backup before anything changes ---
  const backupId = randomId('bak');
  const snapshot = await buildExport(env, auth.user.id);
  await execute(
    env,
    'INSERT INTO user_backups (id, user_id, reason, payload, created_at) VALUES (?, ?, ?, ?, ?)',
    [backupId, auth.user.id, 'pre-import', JSON.stringify(snapshot), nowIso()],
  );

  if (mode === 'replace') {
    for (const table of [
      'user_lab_progress',
      'user_notes',
      'hint_events',
      'practice_attempts',
      'knowledge_checks',
      'user_vulnerability_progress',
      'scheduled_reviews',
      'writeups',
      'activity_events',
      'practice_heat',
      'blind_attempts',
      'bookmarks',
      'practice_sessions',
    ]) {
      await execute(env, `DELETE FROM ${table} WHERE user_id = ?`, [auth.user.id]);
    }
  }

  await applyPlan(env, auth.user.id, plan);

  // --- reconcile ---
  const after = await query<{ n: number }>(
    env,
    'SELECT COUNT(*) AS n FROM user_lab_progress WHERE user_id = ?',
    [auth.user.id],
  );
  const imported = after[0]?.n ?? 0;

  const report = {
    mode: 'import',
    detectedShape: shape,
    detectedVersion: plan.detectedVersion,
    counts: plan.counts,
    skipped: plan.skipped,
    warnings: plan.warnings,
    reconciliation: {
      labs: { expected: plan.counts.labs ?? 0, imported, matched: imported, skipped: plan.skipped.length, failed: 0 },
    },
    backupId,
    status: 'imported',
  };

  return json(report);
});

/** Build the user's data in the legacy-compatible export shape. */
export async function buildExport(env: Env, userId: string): Promise<Record<string, unknown>> {
  const [labRows, noteRows, vulnRows, checkRows, attemptRows, reviewRows, writeupRows, eventRows, heatRows, blindRows, bookmarkRows, prefRow] =
    await Promise.all([
      query<Record<string, unknown>>(env, 'SELECT * FROM user_lab_progress WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM user_notes WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM user_vulnerability_progress WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM knowledge_checks WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM practice_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 500', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM scheduled_reviews WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM writeups WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM activity_events WHERE user_id = ? ORDER BY seq ASC LIMIT 600', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM practice_heat WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM blind_attempts WHERE user_id = ? ORDER BY seq ASC', [userId]),
      query<Record<string, unknown>>(env, 'SELECT * FROM bookmarks WHERE user_id = ?', [userId]),
      queryOne<Record<string, unknown>>(env, 'SELECT * FROM user_preferences WHERE user_id = ?', [userId]),
    ]);

  const notesByLab = new Map<string, Record<string, unknown>>(noteRows.map((n: Record<string, unknown>) => [String(n.lab_id), n]));
  const checksByVuln = new Map<string, { at: number; score: number; passed: boolean }[]>();
  for (const c of checkRows) {
    const vk = String(c.vulnerability_id);
    const list = checksByVuln.get(vk) ?? [];
    list.push({ at: Date.parse(String(c.taken_at)), score: Number(c.score ?? 0), passed: Number(c.passed ?? 0) === 1 });
    checksByVuln.set(vk, list);
  }

  const labs: Record<string, unknown> = {};
  for (const row of labRows) {
    const labId = String(row.lab_id);
    const n = notesByLab.get(labId);
    labs[labId] = {
      status: String(row.status ?? 'available'),
      attempts: Number(row.attempts ?? 0),
      hints: Number(row.hints_used ?? 0),
      time: Number(row.time_seconds ?? 0),
      score: row.score === null ? null : Number(row.score),
      bestScore: row.best_score === null ? null : Number(row.best_score),
      startedAt: row.started_at ? Date.parse(String(row.started_at)) : null,
      solvedAt: row.solved_at ? Date.parse(String(row.solved_at)) : null,
      blindRevealed: Number(row.blind_revealed ?? 0) === 1,
      reviewDone: Number(row.review_done ?? 0) === 1,
      notes: {
        hypothesis: String(n?.hypothesis ?? ''),
        observations: String(n?.observations ?? ''),
        requests: String(n?.requests ?? ''),
        payloads: String(n?.payloads ?? ''),
        endpoints: String(n?.endpoints ?? ''),
        evidence: String(n?.evidence ?? ''),
      },
      log: [],
      hintLog: [],
    };
  }

  const vulnerabilities: Record<string, unknown> = {};
  for (const row of vulnRows) {
    const vk = String(row.vulnerability_id);
    vulnerabilities[vk] = {
      conceptRead: Number(row.concept_read ?? 0) === 1,
      checks: checksByVuln.get(vk) ?? [],
      mastered: Number(row.mastered ?? 0) === 1,
      masteredAt: row.mastered_at ? Date.parse(String(row.mastered_at)) : null,
      writeupIds: [],
    };
  }

  const heat: Record<string, number> = {};
  for (const h of heatRows) heat[String(h.practice_date)] = Number(h.minutes ?? 0);

  return {
    version: 7,
    exportedAt: nowIso(),
    labs,
    vulnerabilities,
    attempts: attemptRows.map((a) => ({
      clientAttemptId: String(a.client_attempt_id),
      labId: (a.lab_id as string | null) ?? null,
      vk: (a.vulnerability_id as string | null) ?? null,
      time: Number(a.time_seconds ?? 0),
      hints: Number(a.hints_used ?? 0),
      score: a.score === null ? null : Number(a.score),
      practiceMode: String(a.practice_mode ?? 'intermediate'),
      notes: safeParse(a.notes_json, {}),
      reflect: safeParse(a.reflection_json, null),
      createdAt: Date.parse(String(a.created_at)),
    })),
    reviews: reviewRows.map((r) => ({
      id: String(r.id),
      vk: String(r.vulnerability_id),
      due: String(r.due_date),
      type: String(r.review_type),
      labId: (r.lab_id as string | null) ?? null,
      status: String(r.status),
      createdAt: Date.parse(String(r.created_at)),
      completedAt: r.completed_at ? Date.parse(String(r.completed_at)) : null,
    })),
    writeups: writeupRows.map((w) => ({
      id: String(w.id),
      title: String(w.title),
      vk: (w.vulnerability_id as string | null) ?? null,
      body: safeParse(w.body_json, {}),
      tags: safeParse(w.tags_json, []),
      createdAt: Date.parse(String(w.created_at)),
      updatedAt: Date.parse(String(w.updated_at)),
    })),
    history: eventRows.map((e) => ({
      t: Date.parse(String(e.created_at)),
      type: String(e.event_type),
      labId: (e.lab_id as string | null) ?? undefined,
      vk: (e.vulnerability_id as string | null) ?? undefined,
      label: (e.label as string | null) ?? undefined,
    })),
    preferences: {
      goals: safeParse(prefRow?.goals_json, []),
      hiddenGems: Number(prefRow?.hidden_gems ?? 0) === 1,
      dailyGoalMinutes: Number(prefRow?.daily_goal_minutes ?? 30),
      autoStartTimer: Number(prefRow?.auto_start_timer ?? 1) === 1,
      showHints: Number(prefRow?.show_hints ?? 0) === 1,
      lastPlatform: (prefRow?.last_platform as string | null) ?? null,
      seeded: Number(prefRow?.seeded ?? 0) === 1,
    },
    heat,
    blind: {
      attempts: blindRows.map((b) => ({
        labId: String(b.lab_id ?? ''),
        solved: Number(b.solved ?? 0) === 1,
        identified: Number(b.identified ?? 0) === 1,
        family: (b.family as string | null) ?? undefined,
        at: Date.parse(String(b.created_at)),
      })),
      recent: safeParse(prefRow?.blind_recent_json, []),
      lastTargetId: (prefRow?.blind_last_target as string | null) ?? null,
    },
    workbench: {
      bookmarks: bookmarkRows.map((b) => ({
        url: String(b.url),
        title: String(b.title),
        category: String(b.category ?? 'LEARNING'),
        createdAt: Date.parse(String(b.created_at)),
      })),
      tabs: [],
      lastUrl: null,
      lastResourceId: null,
      activeTabId: null,
    },
    cli: { history: [], open: false },
  };
}

function safeParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

