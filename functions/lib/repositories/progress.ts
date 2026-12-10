/**
 * User progress repository.
 *
 * Every function takes the **server-derived** `userId` and filters on it.
 * The client never supplies a user id, and no function accepts one from a
 * request body.
 */

import type { Env } from '../db';
import { execute, nowIso, query, queryOne, stmt, toJson } from '../db';
import type {
  Attempt,
  Bookmark,
  HistoryEvent,
  LabNotes,
  LabProgress,
  PracticeMode,
  PracticeSession,
  Progress,
  Reflection,
  Review,
  VulnerabilityProgress,
  Writeup,
} from '../../../shared/types/index.js';
import { blankPreferences, emptyProgress } from '../../../shared/engine/index.js';
import { safeParse } from './catalog.js';

export { safeParse } from './catalog.js';
/** Read every progress record for a user into the shared `Progress` shape. */
export async function getProgressSnapshot(env: Env, userId: string): Promise<Progress> {
  const progress = emptyProgress();

  const [labRows, noteRows, vulnRows, checkRows, attemptRows, reviewRows, writeupRows, eventRows, heatRows, blindRows, bookmarkRows, prefRow, sessionRow] =
    await Promise.all([
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM user_lab_progress WHERE user_id = ?',
        [userId],
      ),
      query<Record<string, unknown>>(env, 'SELECT * FROM user_notes WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM user_vulnerability_progress WHERE user_id = ?',
        [userId],
      ),
      query<Record<string, unknown>>(env, 'SELECT * FROM knowledge_checks WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM practice_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 500',
        [userId],
      ),
      query<Record<string, unknown>>(env, 'SELECT * FROM scheduled_reviews WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM writeups WHERE user_id = ? ORDER BY updated_at DESC LIMIT 500',
        [userId],
      ),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM activity_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 600',
        [userId],
      ),
      query<Record<string, unknown>>(env, 'SELECT * FROM practice_heat WHERE user_id = ?', [userId]),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM blind_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 500',
        [userId],
      ),
      query<Record<string, unknown>>(
        env,
        'SELECT * FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC',
        [userId],
      ),
      queryOne<Record<string, unknown>>(env, 'SELECT * FROM user_preferences WHERE user_id = ?', [userId]),
      queryOne<Record<string, unknown>>(
        env,
        `SELECT * FROM practice_sessions WHERE user_id = ? AND status IN ('active','paused')
          ORDER BY created_at DESC LIMIT 1`,
        [userId],
      ),
    ]);

  const notesByLab = new Map<string, Record<string, unknown>>();
  for (const n of noteRows) notesByLab.set(String(n.lab_id), n);

  for (const row of labRows) {
    const labId = String(row.lab_id);
    const n = notesByLab.get(labId);
    const rec: LabProgress = {
      status: (row.status as LabProgress['status']) ?? 'available',
      attempts: Number(row.attempts ?? 0),
      hints: Number(row.hints_used ?? 0),
      time: Number(row.time_seconds ?? 0),
      score: row.score === null || row.score === undefined ? null : Number(row.score),
      bestScore:
        row.best_score === null || row.best_score === undefined ? null : Number(row.best_score),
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
    progress.labs[labId] = rec;
  }

  const checksByVuln = new Map<string, { at: number; score: number; passed: boolean }[]>();
  for (const c of checkRows) {
    const vk = String(c.vulnerability_id);
    const list = checksByVuln.get(vk) ?? [];
    list.push({
      at: Date.parse(String(c.taken_at)),
      score: Number(c.score ?? 0),
      passed: Number(c.passed ?? 0) === 1,
    });
    checksByVuln.set(vk, list);
  }

  for (const row of vulnRows) {
    const vk = String(row.vulnerability_id);
    const rec: VulnerabilityProgress = {
      conceptRead: Number(row.concept_read ?? 0) === 1,
      checks: checksByVuln.get(vk) ?? [],
      mastered: Number(row.mastered ?? 0) === 1,
      masteredAt: row.mastered_at ? Date.parse(String(row.mastered_at)) : null,
      writeupIds: progress.writeups.filter((w) => w.vk === vk).map((w) => w.id),
    };
    progress.vulnerabilities[vk] = rec;
  }

  progress.attempts = (attemptRows as Record<string, unknown>[]).map(
    (a): Attempt => ({
      clientAttemptId: String(a.client_attempt_id),
      labId: (a.lab_id as string | null) ?? null,
      vk: String(a.vulnerability_id ?? ''),
      time: Number(a.time_seconds ?? 0),
      hints: Number(a.hints_used ?? 0),
      score: a.score === null || a.score === undefined ? null : Number(a.score),
      practiceMode: (a.practice_mode as PracticeMode) ?? 'intermediate',
      notes: safeParse(a.notes_json, {} as Partial<LabNotes>),
      reflect: safeParse(a.reflection_json, undefined as Reflection | undefined),
      createdAt: Date.parse(String(a.created_at)),
    }),
  );

  progress.reviews = (reviewRows as Record<string, unknown>[]).map(
    (r): Review => ({
      id: String(r.id),
      vk: String(r.vulnerability_id),
      due: String(r.due_date),
      type: (r.review_type as Review['type']) ?? 'knowledge_check',
      labId: (r.lab_id as string | null) ?? null,
      status: (r.status as Review['status']) ?? 'scheduled',
      createdAt: Date.parse(String(r.created_at)),
      completedAt: r.completed_at ? Date.parse(String(r.completed_at)) : null,
    }),
  );

  progress.writeups = (writeupRows as Record<string, unknown>[]).map(
    (w): Writeup => ({
      id: String(w.id),
      title: String(w.title),
      vk: (w.vulnerability_id as string | null) ?? null,
      body: safeParse(w.body_json, {} as Record<string, string>),
      tags: safeParse(w.tags_json, [] as string[]),
      createdAt: Date.parse(String(w.created_at)),
      updatedAt: Date.parse(String(w.updated_at)),
    }),
  );

  progress.history = (eventRows as Record<string, unknown>[]).map(
    (e): HistoryEvent => ({
      t: Date.parse(String(e.created_at)),
      type: String(e.event_type),
      labId: (e.lab_id as string | null) ?? undefined,
      vk: (e.vulnerability_id as string | null) ?? undefined,
      label: (e.label as string | null) ?? undefined,
      ...safeParse<Record<string, unknown>>(e.payload_json, {}),
    }),
  );

  for (const h of heatRows) {
    progress.heat[String(h.practice_date)] = Number(h.minutes ?? 0);
  }

  progress.blind = {
    attempts: (blindRows as Record<string, unknown>[]).map((b) => ({
      labId: String(b.lab_id ?? ''),
      solved: Number(b.solved ?? 0) === 1,
      identified: Number(b.identified ?? 0) === 1,
      family: (b.family as string | null) ?? undefined,
      at: Date.parse(String(b.created_at)),
    })),
    recent: safeParse(prefRow?.blind_recent_json, [] as string[]),
    lastTargetId: (prefRow?.blind_last_target as string | null) ?? null,
  };

  progress.bookmarks = (bookmarkRows as Record<string, unknown>[]).map(
    (b): Bookmark => ({
      url: String(b.url),
      title: String(b.title),
      category: String(b.category ?? 'LEARNING'),
      createdAt: Date.parse(String(b.created_at)),
    }),
  );

  progress.preferences = {
    ...blankPreferences(),
    goals: safeParse(prefRow?.goals_json, [] as string[]),
    hiddenGems: Number(prefRow?.hidden_gems ?? 0) === 1,
    dailyGoalMinutes: Number(prefRow?.daily_goal_minutes ?? 30),
    autoStartTimer: Number(prefRow?.auto_start_timer ?? 1) === 1,
    showHints: Number(prefRow?.show_hints ?? 0) === 1,
    lastPlatform: (prefRow?.last_platform as string | null) ?? null,
    seeded: Number(prefRow?.seeded ?? 0) === 1,
    blindRecent: safeParse(prefRow?.blind_recent_json, [] as string[]),
    blindLastTargetId: (prefRow?.blind_last_target as string | null) ?? null,
  };

  if (sessionRow) {
    progress.currentSession = {
      id: String(sessionRow.id),
      labId: String(sessionRow.lab_id),
      practiceMode: (sessionRow.practice_mode as PracticeMode) ?? 'intermediate',
      status: (sessionRow.status as PracticeSession['status']) ?? 'active',
      startedAt: Date.parse(String(sessionRow.started_at)),
      accumulatedSeconds: Number(sessionRow.accumulated_seconds ?? 0),
      runningSince: sessionRow.running_since ? Date.parse(String(sessionRow.running_since)) : null,
      hintsUsed: Number(sessionRow.hints_used ?? 0),
      notes: safeParse(sessionRow.notes_json, {} as Partial<LabNotes>),
      evidence: safeParse(sessionRow.evidence_json, [] as PracticeSession['evidence']),
      createdAt: Date.parse(String(sessionRow.created_at)),
      completedAt: sessionRow.completed_at ? Date.parse(String(sessionRow.completed_at)) : null,
      score: sessionRow.score === null || sessionRow.score === undefined ? null : Number(sessionRow.score),
      reflection: safeParse(sessionRow.reflection_json, null as Reflection | null),
    };
  }

  return progress;
}

/** Ensure a `user_lab_progress` row exists and return it. */
export async function ensureLabProgress(
  env: Env,
  userId: string,
  labId: string,
): Promise<void> {
  await execute(
    env,
    `INSERT INTO user_lab_progress (user_id, lab_id, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id, lab_id) DO NOTHING`,
    [userId, labId, nowIso()],
  );
}

/** Upsert lab progress. */
export async function upsertLabProgress(
  env: Env,
  userId: string,
  labId: string,
  patch: Partial<{
    status: LabProgress['status'];
    attempts: number;
    hints: number;
    time: number;
    score: number | null;
    bestScore: number | null;
    startedAt: string | null;
    solvedAt: string | null;
    blindRevealed: boolean;
    reviewDone: boolean;
  }>,
): Promise<void> {
  const now = nowIso();
  // Insert the row with the schema defaults first, then apply the patch with
  // COALESCE. A partial patch must never write NULL into a NOT NULL column.
  await execute(
    env,
    `INSERT INTO user_lab_progress (user_id, lab_id, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id, lab_id) DO NOTHING`,
    [userId, labId, now],
  );

  await execute(
    env,
    `UPDATE user_lab_progress SET
       status         = COALESCE(?, status),
       attempts       = COALESCE(?, attempts),
       hints_used     = COALESCE(?, hints_used),
       time_seconds   = COALESCE(?, time_seconds),
       score          = COALESCE(?, score),
       best_score     = MAX(COALESCE(?, 0), COALESCE(best_score, 0)),
       started_at     = COALESCE(?, started_at),
       solved_at      = COALESCE(?, solved_at),
       blind_revealed = MAX(blind_revealed, COALESCE(?, 0)),
       review_done    = MAX(review_done, COALESCE(?, 0)),
       updated_at     = ?
     WHERE user_id = ? AND lab_id = ?`,
    [
      patch.status ?? null,
      patch.attempts ?? null,
      patch.hints ?? null,
      patch.time ?? null,
      patch.score ?? null,
      patch.bestScore ?? null,
      patch.startedAt ?? null,
      patch.solvedAt ?? null,
      patch.blindRevealed ? 1 : 0,
      patch.reviewDone ? 1 : 0,
      now,
      userId,
      labId,
    ],
  );
}

/** Save the six structured note fields for a lab. */
export async function saveNotes(env: Env, userId: string, labId: string, notes: Partial<LabNotes>): Promise<void> {
  const now = nowIso();
  await execute(
    env,
    `INSERT INTO user_notes (user_id, lab_id, hypothesis, observations, requests, payloads, endpoints, evidence, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, lab_id) DO UPDATE SET
       hypothesis   = excluded.hypothesis,
       observations = excluded.observations,
       requests     = excluded.requests,
       payloads     = excluded.payloads,
       endpoints    = excluded.endpoints,
       evidence     = excluded.evidence,
       updated_at   = excluded.updated_at`,
    [
      userId,
      labId,
      notes.hypothesis ?? '',
      notes.observations ?? '',
      notes.requests ?? '',
      notes.payloads ?? '',
      notes.endpoints ?? '',
      notes.evidence ?? '',
      now,
    ],
  );
}

/** Record a hint usage and bump the counter on the lab progress row. */
export async function recordHint(
  env: Env,
  userId: string,
  labId: string,
  index: number | undefined,
  label: string | undefined,
): Promise<number> {
  const seqRow = await queryOne<{ n: number }>(
    env,
    'SELECT COALESCE(MAX(seq), -1) + 1 AS n FROM hint_events WHERE user_id = ? AND lab_id = ?',
    [userId, labId],
  );
  const seq = seqRow?.n ?? 0;
  const id = `hint_${userId}_${labId}_${seq}`;

  await execute(
    env,
    `INSERT INTO hint_events (id, user_id, lab_id, seq, label, hint_index, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, lab_id, seq) DO NOTHING`,
    [id, userId, labId, seq, label ?? null, index ?? null, nowIso()],
  );

  await execute(
    env,
    `UPDATE user_lab_progress SET hints_used = hints_used + 1, updated_at = ?
      WHERE user_id = ? AND lab_id = ?`,
    [nowIso(), userId, labId],
  );

  const row = await queryOne<{ n: number }>(
    env,
    'SELECT hints_used AS n FROM user_lab_progress WHERE user_id = ? AND lab_id = ?',
    [userId, labId],
  );
  return row?.n ?? 0;
}

/** Record an activity event. */
export async function recordEvent(
  env: Env,
  userId: string,
  eventType: string,
  payload: {
    labId?: string | null;
    vulnerabilityKey?: string | null;
    label?: string | null;
    data?: Record<string, unknown>;
  } = {},
): Promise<void> {
  const seqRow = await queryOne<{ n: number }>(
    env,
    'SELECT COALESCE(MAX(seq), -1) + 1 AS n FROM activity_events WHERE user_id = ?',
    [userId],
  );
  const seq = seqRow?.n ?? 0;
  await execute(
    env,
    `INSERT INTO activity_events (id, user_id, seq, event_type, lab_id, vulnerability_id, label, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `evt_${userId}_${seq}`,
      userId,
      seq,
      eventType,
      payload.labId ?? null,
      payload.vulnerabilityKey ?? null,
      payload.label ?? null,
      payload.data ? toJson(payload.data) : null,
      nowIso(),
    ],
  );
}

/** Add minutes to the practice heatmap for a date. */
export async function addHeat(env: Env, userId: string, date: string, minutes: number): Promise<void> {
  await execute(
    env,
    `INSERT INTO practice_heat (user_id, practice_date, minutes) VALUES (?, ?, ?)
       ON CONFLICT (user_id, practice_date) DO UPDATE SET minutes = practice_heat.minutes + excluded.minutes`,
    [userId, date, minutes],
  );
}

/** Update preferences. */
export async function updatePreferences(
  env: Env,
  userId: string,
  patch: {
    goals?: string[];
    hiddenGems?: boolean;
    dailyGoalMinutes?: number;
    autoStartTimer?: boolean;
    showHints?: boolean;
    lastPlatform?: string | null;
    defaultPracticeMode?: string;
  },
): Promise<void> {
  await execute(
    env,
    `INSERT INTO user_preferences (user_id, updated_at) VALUES (?, ?)
       ON CONFLICT (user_id) DO NOTHING`,
    [userId, nowIso()],
  );

  await execute(
    env,
    `UPDATE user_preferences SET
       goals_json             = COALESCE(?, goals_json),
       hidden_gems            = COALESCE(?, hidden_gems),
       daily_goal_minutes     = COALESCE(?, daily_goal_minutes),
       auto_start_timer       = COALESCE(?, auto_start_timer),
       show_hints             = COALESCE(?, show_hints),
       last_platform          = CASE WHEN ? THEN ? ELSE last_platform END,
       default_practice_mode  = COALESCE(?, default_practice_mode),
       updated_at             = ?
     WHERE user_id = ?`,
    [
      patch.goals ? toJson(patch.goals) : null,
      patch.hiddenGems === undefined ? null : patch.hiddenGems ? 1 : 0,
      patch.dailyGoalMinutes ?? null,
      patch.autoStartTimer === undefined ? null : patch.autoStartTimer ? 1 : 0,
      patch.showHints === undefined ? null : patch.showHints ? 1 : 0,
      patch.lastPlatform === undefined ? 0 : 1,
      patch.lastPlatform ?? null,
      patch.defaultPracticeMode ?? null,
      nowIso(),
      userId,
    ],
  );
}

/** Write a mastery snapshot for a vulnerability. */
export async function saveMasterySnapshot(
  env: Env,
  userId: string,
  vulnerabilityKey: string,
  snapshot: {
    score: number;
    bars: Record<string, number>;
    reqs: Record<string, boolean>;
    mastered: boolean;
    missing: string[];
    avgScore: number;
    counts: Record<string, number>;
    hintHeavy: boolean;
  },
  source = 'computed',
): Promise<void> {
  await execute(
    env,
    `INSERT INTO mastery_snapshots
       (id, user_id, vulnerability_id, score, bars_json, reqs_json, mastered, missing_json,
        avg_score, counts_json, hint_heavy, source, computed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         score = excluded.score, bars_json = excluded.bars_json, reqs_json = excluded.reqs_json,
         mastered = excluded.mastered, missing_json = excluded.missing_json,
         avg_score = excluded.avg_score, counts_json = excluded.counts_json,
         hint_heavy = excluded.hint_heavy, source = excluded.source, computed_at = excluded.computed_at`,
    [
      `ms_${userId}_${vulnerabilityKey}`,
      userId,
      vulnerabilityKey,
      snapshot.score,
      toJson(snapshot.bars),
      toJson(snapshot.reqs),
      snapshot.mastered ? 1 : 0,
      toJson(snapshot.missing),
      snapshot.avgScore,
      toJson(snapshot.counts),
      snapshot.hintHeavy ? 1 : 0,
      source,
      nowIso(),
    ],
  );
}

/** Invalidate the derived snapshots for a vulnerability. */
export async function invalidateMastery(env: Env, userId: string, vulnerabilityKey: string): Promise<void> {
  await execute(env, 'DELETE FROM mastery_snapshots WHERE user_id = ? AND vulnerability_id = ?', [
    userId,
    vulnerabilityKey,
  ]);
}

/** Batch helper re-export so route handlers can compose atomic writes. */
export { stmt };
