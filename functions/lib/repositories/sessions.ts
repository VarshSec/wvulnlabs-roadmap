/**
 * Practice session and attempt repository.
 */

import type { Env } from '../db';
import { execute, nowIso, query, queryOne } from '../db';
import type { LabNotes, PracticeMode, PracticeSession, Reflection } from '../../../shared/types/index.js';
import { randomId } from '../auth.js';
import { safeParse } from './catalog.js';

/** Create a practice session. */
export async function createSession(
  env: Env,
  userId: string,
  labId: string,
  practiceMode: PracticeMode,
  startTimer: boolean,
): Promise<PracticeSession> {
  const id = randomId('ps');
  const now = nowIso();
  const runningSince = startTimer ? now : null;

  await execute(
    env,
    `INSERT INTO practice_sessions
       (id, user_id, lab_id, practice_mode, status, started_at, accumulated_seconds, running_since,
        hints_used, notes_json, evidence_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, '{}', '[]', ?)`,
    [id, userId, labId, practiceMode, startTimer ? 'active' : 'paused', now, runningSince, now],
  );

  await execute(
    env,
    `INSERT INTO user_lab_progress (user_id, lab_id, status, started_at, updated_at)
     VALUES (?, ?, 'in_progress', ?, ?)
       ON CONFLICT (user_id, lab_id) DO UPDATE SET
         status = CASE WHEN user_lab_progress.status = 'solved' THEN 'solved' ELSE 'in_progress' END,
         started_at = COALESCE(user_lab_progress.started_at, excluded.started_at),
         updated_at = excluded.updated_at`,
    [userId, labId, now, now],
  );

  return {
    id,
    labId,
    practiceMode,
    status: startTimer ? 'active' : 'paused',
    startedAt: Date.parse(now),
    accumulatedSeconds: 0,
    runningSince: startTimer ? Date.parse(now) : null,
    hintsUsed: 0,
    notes: {},
    evidence: [],
    createdAt: Date.parse(now),
    completedAt: null,
    score: null,
    reflection: null,
  };
}

/** Load a session, scoped to the user. */
export async function getSession(env: Env, userId: string, id: string): Promise<PracticeSession | null> {
  const row = await queryOne<Record<string, unknown>>(
    env,
    'SELECT * FROM practice_sessions WHERE id = ? AND user_id = ? LIMIT 1',
    [id, userId],
  );
  if (!row) return null;

  return {
    id: String(row.id),
    labId: String(row.lab_id),
    practiceMode: (row.practice_mode as PracticeMode) ?? 'intermediate',
    status: (row.status as PracticeSession['status']) ?? 'active',
    startedAt: Date.parse(String(row.started_at)),
    accumulatedSeconds: Number(row.accumulated_seconds ?? 0),
    runningSince: row.running_since ? Date.parse(String(row.running_since)) : null,
    hintsUsed: Number(row.hints_used ?? 0),
    notes: safeParse(row.notes_json, {} as Partial<LabNotes>),
    evidence: safeParse(row.evidence_json, [] as PracticeSession['evidence']),
    createdAt: Date.parse(String(row.created_at)),
    completedAt: row.completed_at ? Date.parse(String(row.completed_at)) : null,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    reflection: safeParse(row.reflection_json, null as Reflection | null),
  };
}

/** Update a session. */
export async function updateSession(
  env: Env,
  userId: string,
  id: string,
  patch: {
    status?: 'active' | 'paused' | 'abandoned';
    accumulatedSeconds?: number;
    notes?: Partial<LabNotes>;
    evidence?: PracticeSession['evidence'];
  },
): Promise<boolean> {
  const existing = await getSession(env, userId, id);
  if (!existing) return false;

  const now = nowIso();
  let runningSince: string | null = existing.runningSince ? new Date(existing.runningSince).toISOString() : null;
  let accumulated = existing.accumulatedSeconds;

  if (patch.status === 'paused' || patch.status === 'abandoned') {
    if (existing.runningSince) {
      accumulated += Math.max(0, Math.round((Date.now() - existing.runningSince) / 1000));
    }
    runningSince = null;
  } else if (patch.status === 'active') {
    runningSince = now;
  }

  if (typeof patch.accumulatedSeconds === 'number') {
    accumulated = patch.accumulatedSeconds;
  }

  await execute(
    env,
    `UPDATE practice_sessions SET
       status = COALESCE(?, status),
       accumulated_seconds = ?,
       running_since = ?,
       notes_json = COALESCE(?, notes_json),
       evidence_json = COALESCE(?, evidence_json),
       completed_at = CASE WHEN ? IN ('abandoned') THEN ? ELSE completed_at END
     WHERE id = ? AND user_id = ?`,
    [
      patch.status ?? null,
      accumulated,
      runningSince,
      patch.notes ? JSON.stringify(patch.notes) : null,
      patch.evidence ? JSON.stringify(patch.evidence) : null,
      patch.status ?? '',
      now,
      id,
      userId,
    ],
  );

  return true;
}

/** Complete a session: persist the score, reflection and the lab progress. */
export async function completeSession(
  env: Env,
  userId: string,
  id: string,
  result: { score: number; reflection: Reflection | null; notes: Partial<LabNotes> | null },
): Promise<PracticeSession | null> {
  const existing = await getSession(env, userId, id);
  if (!existing) return null;

  const now = nowIso();
  let accumulated = existing.accumulatedSeconds;
  if (existing.runningSince) {
    accumulated += Math.max(0, Math.round((Date.now() - existing.runningSince) / 1000));
  }

  await execute(
    env,
    `UPDATE practice_sessions SET
       status = 'completed', accumulated_seconds = ?, running_since = NULL,
       score = ?, reflection_json = ?, notes_json = COALESCE(?, notes_json), completed_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      accumulated,
      result.score,
      result.reflection ? JSON.stringify(result.reflection) : null,
      result.notes ? JSON.stringify(result.notes) : null,
      now,
      id,
      userId,
    ],
  );

  return { ...existing, status: 'completed', accumulatedSeconds: accumulated, score: result.score };
}

/** List a user's sessions, newest first. */
export async function listSessions(env: Env, userId: string, limit = 50): Promise<PracticeSession[]> {
  const rows = await query<Record<string, unknown>>(
    env,
    'SELECT * FROM practice_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [userId, limit],
  );
  return rows.map((row) => ({
    id: String(row.id),
    labId: String(row.lab_id),
    practiceMode: (row.practice_mode as PracticeMode) ?? 'intermediate',
    status: (row.status as PracticeSession['status']) ?? 'active',
    startedAt: Date.parse(String(row.started_at)),
    accumulatedSeconds: Number(row.accumulated_seconds ?? 0),
    runningSince: row.running_since ? Date.parse(String(row.running_since)) : null,
    hintsUsed: Number(row.hints_used ?? 0),
    notes: safeParse(row.notes_json, {} as Partial<LabNotes>),
    evidence: safeParse(row.evidence_json, [] as PracticeSession['evidence']),
    createdAt: Date.parse(String(row.created_at)),
    completedAt: row.completed_at ? Date.parse(String(row.completed_at)) : null,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    reflection: safeParse(row.reflection_json, null as Reflection | null),
  }));
}

/**
 * Record an attempt.
 *
 * `clientAttemptId` makes this idempotent: replaying the same request updates
 * the existing attempt instead of creating a second one.
 */
export async function recordAttempt(
  env: Env,
  userId: string,
  attempt: {
    clientAttemptId: string;
    labId: string | null;
    vulnerabilityKey: string | null;
    practiceMode: PracticeMode;
    timeSeconds: number;
    hintsUsed: number;
    score: number | null;
    notes: Partial<LabNotes> | null;
    reflection: Reflection | null;
  },
): Promise<{ id: string; created: boolean }> {
  const existing = await queryOne<{ id: string }>(
    env,
    'SELECT id FROM practice_attempts WHERE user_id = ? AND client_attempt_id = ? LIMIT 1',
    [userId, attempt.clientAttemptId],
  );
  if (existing) return { id: existing.id, created: false };

  const id = randomId('att');
  await execute(
    env,
    `INSERT INTO practice_attempts
       (id, user_id, client_attempt_id, lab_id, vulnerability_id, practice_mode,
        time_seconds, hints_used, score, notes_json, reflection_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, client_attempt_id) DO NOTHING`,
    [
      id,
      userId,
      attempt.clientAttemptId,
      attempt.labId,
      attempt.vulnerabilityKey,
      attempt.practiceMode,
      attempt.timeSeconds,
      attempt.hintsUsed,
      attempt.score,
      JSON.stringify(attempt.notes ?? {}),
      attempt.reflection ? JSON.stringify(attempt.reflection) : null,
      nowIso(),
    ],
  );

  const row = await queryOne<{ id: string }>(
    env,
    'SELECT id FROM practice_attempts WHERE user_id = ? AND client_attempt_id = ? LIMIT 1',
    [userId, attempt.clientAttemptId],
  );

  return { id: row?.id ?? id, created: true };
}

/** The user's attempts, newest first. */
export async function listAttempts(env: Env, userId: string, limit = 100) {
  return query<Record<string, unknown>>(
    env,
    'SELECT * FROM practice_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [userId, limit],
  );
}
