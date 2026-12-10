/**
 * Ownership integration tests.
 *
 * The core security property: **one user must never be able to read or
 * modify another user's private records.** Every private endpoint is checked
 * with the wrong user's identifier.
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as register } from '../../functions/api/v1/auth/register.js';
import { onRequest as progress } from '../../functions/api/v1/me/progress.js';
import { onRequest as notes } from '../../functions/api/v1/notes/index.js';
import { onRequest as writeupsIndex } from '../../functions/api/v1/writeups/index.js';
import { onRequest as writeupById } from '../../functions/api/v1/writeups/[id].js';
import { onRequest as bookmarks } from '../../functions/api/v1/bookmarks/index.js';
import { onRequest as preferences } from '../../functions/api/v1/preferences/index.js';
import { onRequest as sessions } from '../../functions/api/v1/sessions/index.js';
import { onRequest as sessionById } from '../../functions/api/v1/sessions/[id].js';
import { onRequest as attempts } from '../../functions/api/v1/attempts/index.js';
import { onRequest as hints } from '../../functions/api/v1/hints/index.js';
import { onRequest as reviews } from '../../functions/api/v1/reviews/index.js';
import { onRequest as reviewById } from '../../functions/api/v1/reviews/[id].js';
import { onRequest as exportData } from '../../functions/api/v1/me/export.js';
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

/** Register a user and return its cookie + CSRF token. */
async function makeUser(email: string): Promise<{ cookie: string; csrf: string; id: string }> {
  const res = await register(
    apiRequest('/auth/register', { method: 'POST', body: { email, password: 'longenough1' } }),
    testEnv(),
    ctx(),
  );
  const body = await json<{ user: { id: string } }>(res);
  return { cookie: cookieHeader(res), csrf: csrfFrom(res), id: body.user.id };
}

describe('cross-user isolation', () => {
  it('does not leak one user notes into another user progress', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await notes(
      apiRequest('/notes', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { labId: 'sqli-1', notes: { observations: "alice's private notes" } },
      }),
      testEnv(),
      ctx(),
    );

    const bobProgress = await progress(apiRequest('/me/progress', { cookie: bob.cookie }), testEnv(), ctx());
    const body = await json<{ progress: { labs: Record<string, { notes: { observations: string } }> } }>(bobProgress);
    const bobLab = body.progress.labs['sqli-1'];
    expect(bobLab === undefined || bobLab.notes.observations === '').toBe(true);
    expect(JSON.stringify(body)).not.toContain("alice's private notes");
  });

  it('does not leak one user writeups into another user export', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await writeupsIndex(
      apiRequest('/writeups', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { title: "Alice's writeup", body: { what: 'secret' } },
      }),
      testEnv(),
      ctx(),
    );

    const bobExport = await exportData(apiRequest('/me/export', { cookie: bob.cookie }), testEnv(), ctx());
    const text = await bobExport.text();
    expect(text).not.toContain("Alice's writeup");
  });

  it('does not let one user delete another user writeup', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    const created = await writeupsIndex(
      apiRequest('/writeups', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { title: "Alice's writeup" },
      }),
      testEnv(),
      ctx(),
    );
    const { writeup } = await json<{ writeup: { id: string } }>(created);

    const res = await writeupById(
      apiRequest(`/writeups/${writeup.id}`, {
        method: 'DELETE',
        cookie: bob.cookie,
        headers: { 'X-CSRF-Token': bob.csrf },
      }),
      testEnv(),
      ctx({ id: writeup.id }),
    );
    expect(res.status).toBe(404);

    // Alice's writeup still exists.
    const aliceList = await writeupsIndex(apiRequest('/writeups', { cookie: alice.cookie }), testEnv(), ctx());
    const body = await json<{ writeups: { id: string }[] }>(aliceList);
    expect(body.writeups.some((w) => w.id === writeup.id)).toBe(true);
  });

  it('does not let one user update another user preferences', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await preferences(
      apiRequest('/preferences', {
        method: 'PATCH',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { dailyGoalMinutes: 99 },
      }),
      testEnv(),
      ctx(),
    );

    const bobPrefs = await preferences(apiRequest('/preferences', { cookie: bob.cookie }), testEnv(), ctx());
    const body = await json<{ preferences: { dailyGoalMinutes: number } }>(bobPrefs);
    expect(body.preferences.dailyGoalMinutes).toBe(30);
  });

  it("does not let one user complete another user's session", async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    const created = await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { labId: 'sqli-1', practiceMode: 'guided' },
      }),
      testEnv(),
      ctx(),
    );
    const { session } = await json<{ session: { id: string } }>(created);

    const res = await sessionById(
      apiRequest(`/sessions/${session.id}`, {
        method: 'PATCH',
        cookie: bob.cookie,
        headers: { 'X-CSRF-Token': bob.csrf },
        body: { status: 'paused' },
      }),
      testEnv(),
      ctx({ id: session.id }),
    );
    expect(res.status).toBe(404);
  });

  it("does not let one user complete another user's review", async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    // Alice schedules a review; Bob tries to complete it.
    const scheduled = await reviews(
      apiRequest('/reviews', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { vulnerabilityKey: 'sqli' },
      }),
      testEnv(),
      ctx(),
    );
    const { reviews: made } = await json<{ reviews: { id: string }[] }>(scheduled);
    const reviewId = made[0]!.id;

    const res = await reviewById(
      apiRequest(`/reviews/${reviewId}`, {
        method: 'POST',
        cookie: bob.cookie,
        headers: { 'X-CSRF-Token': bob.csrf },
        body: { action: 'complete' },
      }),
      testEnv(),
      ctx({ id: reviewId }),
    );
    expect(res.status).toBe(404);
  });

  it('scopes bookmarks to the owner', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await bookmarks(
      apiRequest('/bookmarks', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { url: 'https://example.com/alice', title: 'Alice bookmark' },
      }),
      testEnv(),
      ctx(),
    );

    const bobBookmarks = await bookmarks(apiRequest('/bookmarks', { cookie: bob.cookie }), testEnv(), ctx());
    const body = await json<{ bookmarks: unknown[] }>(bobBookmarks);
    expect(body.bookmarks).toEqual([]);
  });
});

describe('mass-assignment protection', () => {
  it('ignores a userId supplied in the request body', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await sessions(
      apiRequest('/sessions', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { labId: 'sqli-1', practiceMode: 'guided', userId: bob.id },
      }),
      testEnv(),
      ctx(),
    );

    const bobProgress = await progress(apiRequest('/me/progress', { cookie: bob.cookie }), testEnv(), ctx());
    const body = await json<{ progress: { currentSession: unknown } }>(bobProgress);
    expect(body.progress.currentSession).toBeNull();
  });

  it('ignores a userId supplied in an attempt', async () => {
    const alice = await makeUser('alice@example.com');
    const bob = await makeUser('bob@example.com');

    await attempts(
      apiRequest('/attempts', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { clientAttemptId: 'client-attempt-0001', labId: 'sqli-1', userId: bob.id },
      }),
      testEnv(),
      ctx(),
    );

    const bobProgress = await progress(apiRequest('/me/progress', { cookie: bob.cookie }), testEnv(), ctx());
    const body = await json<{ progress: { attempts: unknown[] } }>(bobProgress);
    expect(body.progress.attempts).toEqual([]);
  });
});

describe('CSRF enforcement', () => {
  it('rejects a mutation with no CSRF header', async () => {
    const alice = await makeUser('alice@example.com');
    const res = await notes(
      apiRequest('/notes', {
        method: 'POST',
        cookie: alice.cookie,
        body: { labId: 'sqli-1', notes: { observations: 'x' } },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(403);
  });

  it('rejects a mutation with a wrong CSRF token', async () => {
    const alice = await makeUser('alice@example.com');
    const res = await notes(
      apiRequest('/notes', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': 'not-the-right-token' },
        body: { labId: 'sqli-1', notes: { observations: 'x' } },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(403);
  });

  it('rejects a mutation with a mismatched CSRF cookie and header', async () => {
    const alice = await makeUser('alice@example.com');
    // Replace the CSRF cookie value, keeping the session cookie intact.
    const mismatched = alice.cookie.replace(/csrf=[^;]+/, 'csrf=some-other-value');
    expect(mismatched).not.toBe(alice.cookie);
    const res = await notes(
      apiRequest('/notes', {
        method: 'POST',
        cookie: mismatched,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { labId: 'sqli-1', notes: { observations: 'x' } },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(403);
  });

  it('rejects a cross-origin mutation', async () => {
    const alice = await makeUser('alice@example.com');
    const res = await notes(
      apiRequest('/notes', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf, Origin: 'https://evil.example.com' },
        body: { labId: 'sqli-1', notes: { observations: 'x' } },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(403);
  });
});

describe('hint and attempt ownership', () => {
  it('rejects a hint for a lab that does not exist', async () => {
    const alice = await makeUser('alice@example.com');
    const res = await hints(
      apiRequest('/hints', {
        method: 'POST',
        cookie: alice.cookie,
        headers: { 'X-CSRF-Token': alice.csrf },
        body: { labId: 'no-such-lab' },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(404);
  });
});
