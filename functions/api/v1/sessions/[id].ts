/**
 * PATCH  /api/v1/sessions/:id — pause, resume or abandon a session.
 * POST   /api/v1/sessions/:id/complete — submit the outcome.
 *
 * The server owns the elapsed time. A client can never inflate its own
 * recorded duration beyond what the server observed.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { computeScore } from '../../../lib/engine.js';
import { getLab } from '../../../lib/repositories/catalog.js';
import { getSession, completeSession, recordAttempt, updateSession } from '../../../lib/repositories/sessions.js';
import { recordEvent, saveNotes, upsertLabProgress } from '../../../lib/repositories/progress.js';
import {
  completeSessionSchema,
  updateSessionSchema,
} from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env, ctx) => {
  const auth = await requireUser(env, request);
  const id = ctx.params?.id ?? '';
  if (!id) return error('validation_failed', 'A session id is required.');

  const existing = await getSession(env, auth.user.id, id);
  if (!existing) return error('not_found', 'No such session.');

  if (request.method === 'PATCH') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = updateSessionSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    const ok = await updateSession(env, auth.user.id, id, parsed.data);
    if (!ok) return error('not_found', 'No such session.');

    if (parsed.data.notes) {
      await saveNotes(env, auth.user.id, existing.labId, parsed.data.notes);
    }

    const updated = await getSession(env, auth.user.id, id);
    return json({ session: updated });
  }

  if (request.method === 'POST') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = completeSessionSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    const lab = await getLab(env, existing.labId);
    if (!lab) return error('not_found', 'No such lab.');

    // The score is computed server-side from the evidence, never accepted from
    // the client.
    const durationSeconds =
      existing.runningSince !== null
        ? existing.accumulatedSeconds + Math.round((Date.now() - existing.runningSince) / 1000)
        : existing.accumulatedSeconds;

    const score = computeScore(
      {
        id: lab.id,
        title: lab.title,
        url: lab.url ?? '',
        v: lab.vulnerabilityId,
        plat: lab.platformId,
        resourceType: lab.resourceType as 'LAB',
        type: lab.labType as 'guided',
        estimatedMinutes: lab.estimatedMinutes ?? 30,
      },
      {
        time: durationSeconds,
        hints: existing.hintsUsed,
        notes: parsed.data.notes ?? existing.notes,
      },
      parsed.data.reflection ?? null,
    );

    const completed = await completeSession(env, auth.user.id, id, {
      score: score.total,
      reflection: parsed.data.reflection ?? null,
      notes: parsed.data.notes ?? null,
    });

    if (parsed.data.notes) {
      await saveNotes(env, auth.user.id, existing.labId, parsed.data.notes);
    }

    await upsertLabProgress(env, auth.user.id, existing.labId, {
      status: 'solved',
      time: durationSeconds,
      score: score.total,
      bestScore: score.total,
      hints: existing.hintsUsed,
      solvedAt: new Date().toISOString(),
    });

    const attemptId = parsed.data.clientAttemptId ?? `session:${id}`;
    await recordAttempt(env, auth.user.id, {
      clientAttemptId: attemptId,
      labId: existing.labId,
      vulnerabilityKey: lab.vulnerabilityId,
      practiceMode: existing.practiceMode,
      timeSeconds: durationSeconds,
      hintsUsed: existing.hintsUsed,
      score: score.total,
      notes: parsed.data.notes ?? null,
      reflection: parsed.data.reflection ?? null,
    });

    await recordEvent(env, auth.user.id, 'solved', {
      labId: existing.labId,
      vulnerabilityKey: lab.vulnerabilityId,
      label: lab.title,
      data: { score: score.total },
    });

    return json({ session: completed, score });
  }

  return error('method_not_allowed', 'Use PATCH or POST.');
});
