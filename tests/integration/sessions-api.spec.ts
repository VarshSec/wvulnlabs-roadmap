/**
 * Practice session and attempt integration tests.
 *
 * The server owns the elapsed time: a client cannot inflate its own recorded
 * duration, and a replayed completion does not create a second attempt.
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as register } from '../../functions/api/v1/auth/register.js';
import { onRequest as sessions } from '../../functions/api/v1/sessions/index.js';
import { onRequest as sessionById } from '../../functions/api/v1/sessions/[id].js';
import { onRequest as attempts } from '../../functions/api/v1/attempts/index.js';
import { onRequest as progress } from '../../functions/api/v1/me/progress.js';
import {
  apiRequest,
  applySchema,
  cookieHeader,
  csrfFrom,
  ctx,
  json,
  resetUserData,
  seedFixtureCatalogue,
  testEnv,
} from './helpers.js';

beforeAll(async () => {
  await applySchema();
  await seedFixtureCatalogue();
});

beforeEach(async () => {
  await resetUserData();
});

async function makeUser() {
  const res = await register(
    apiRequest('/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'longenough1' } }),
    testEnv(),
    ctx(),
  );
  return { cookie: cookieHeader(res), csrf: csrfFrom(res) };
}

describe('practice sessions', () => {
  it('starts a session and records the lab as in progress', async () => {
    const user = await makeUser();
    const res = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-1', practiceMode: 'guided' },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(201);
    const { session } = await json<{ session: { id: string; labId: string; practiceMode: string } }>(res);
    expect(session.labId).toBe('sqli-1');
    expect(session.practiceMode).toBe('guided');

    const row = await testEnv().DB.prepare('SELECT status FROM user_lab_progress WHERE lab_id = ?').bind('sqli-1').first<{ status: string }>();
    expect(row?.status).toBe('in_progress');
  });

  it('rejects a session for an unknown lab', async () => {
    const user = await makeUser();
    const res = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'nope' },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(404);
  });

  it('infers the practice mode from the lab type', async () => {
    const user = await makeUser();
    const res = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-3' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { practiceMode: string } }>(res);
    expect(session.practiceMode).toBe('blind');
  });

  it('accumulates time while running and stops when paused', async () => {
    const user = await makeUser();
    const created = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-1' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { id: string } }>(created);

    await sessionById(
      apiRequest(`/sessions/${session.id}`, {
        method: 'PATCH',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { status: 'paused' },
      }),
      testEnv(),
      ctx({ id: session.id }),
    );

    const row = await testEnv().DB.prepare('SELECT status, running_since, accumulated_seconds FROM practice_sessions WHERE id = ?')
      .bind(session.id)
      .first<{ status: string; running_since: string | null; accumulated_seconds: number }>();
    expect(row?.status).toBe('paused');
    expect(row?.running_since).toBeNull();
    expect(row?.accumulated_seconds).toBeGreaterThanOrEqual(0);
  });

  it('completes a session, computes the score and records the attempt', async () => {
    const user = await makeUser();
    const created = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-1' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { id: string } }>(created);

    const res = await sessionById(
      apiRequest(`/sessions/${session.id}/complete`, {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { clientAttemptId: 'client-attempt-0001', reflection: { found: true, why: 'I found it' } },
      }),
      testEnv(),
      ctx({ id: session.id }),
    );
    expect(res.status).toBe(200);
    const body = await json<{ score: { total: number } }>(res);
    expect(body.score.total).toBeGreaterThan(0);
    expect(body.score.total).toBeLessThanOrEqual(100);

    const attemptsRow = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM practice_attempts').first<{ n: number }>();
    expect(Number(attemptsRow?.n)).toBe(1);
  });

  it('is idempotent — a replayed completion does not create a second attempt', async () => {
    const user = await makeUser();
    const created = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-1' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { id: string } }>(created);

    const body = { clientAttemptId: 'client-attempt-0002', reflection: { found: true } };
    await sessionById(
      apiRequest(`/sessions/${session.id}/complete`, { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }),
      testEnv(),
      ctx({ id: session.id }),
    );
    await sessionById(
      apiRequest(`/sessions/${session.id}/complete`, { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }),
      testEnv(),
      ctx({ id: session.id }),
    );

    const row = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM practice_attempts').first<{ n: number }>();
    expect(Number(row?.n)).toBe(1);
  });

  it('does not let a client set its own score', async () => {
    const user = await makeUser();
    const created = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { labId: 'sqli-1' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { id: string } }>(created);

    const res = await sessionById(
      apiRequest(`/sessions/${session.id}/complete`, {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { score: 100, reflection: { found: true } },
      }),
      testEnv(),
      ctx({ id: session.id }),
    );
    const body = await json<{ score: { total: number } }>(res);
    // The submitted `score` is ignored; the server computes its own.
    expect(body.score.total).toBeLessThan(100);
  });
});

describe('attempts', () => {
  it('records an attempt', async () => {
    const user = await makeUser();
    const res = await attempts(
      apiRequest('/attempts', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { clientAttemptId: 'client-attempt-0003', labId: 'sqli-1', timeSeconds: 600, hintsUsed: 0, score: 80 },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(200);
    const body = await json<{ created: boolean }>(res);
    expect(body.created).toBe(true);
  });

  it('is idempotent on the client attempt id', async () => {
    const user = await makeUser();
    const body = { clientAttemptId: 'client-attempt-0004', labId: 'sqli-1', timeSeconds: 60 };
    const first = await attempts(
      apiRequest('/attempts', { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }),
      testEnv(),
      ctx(),
    );
    const second = await attempts(
      apiRequest('/attempts', { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }),
      testEnv(),
      ctx(),
    );
    expect((await json<{ created: boolean }>(first)).created).toBe(true);
    expect((await json<{ created: boolean }>(second)).created).toBe(false);

    const row = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM practice_attempts').first<{ n: number }>();
    expect(Number(row?.n)).toBe(1);
  });

  it('rejects an invalid score', async () => {
    const user = await makeUser();
    const res = await attempts(
      apiRequest('/attempts', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { clientAttemptId: 'client-attempt-0005', score: 500 },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(400);
  });
});

describe('progress snapshot', () => {
  it('returns the user records in the shared shape', async () => {
    const user = await makeUser();
    await attempts(
      apiRequest('/attempts', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { clientAttemptId: 'client-attempt-0006', labId: 'sqli-1', timeSeconds: 60, score: 70 },
      }),
      testEnv(),
      ctx(),
    );

    const res = await progress(apiRequest('/me/progress', { cookie: user.cookie }), testEnv(), ctx());
    const body = await json<{ progress: { attempts: unknown[]; labs: Record<string, unknown> } }>(res);
    expect(body.progress.attempts.length).toBe(1);
    expect(body.progress.labs['sqli-1']).toBeDefined();
  });
});
