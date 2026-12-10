/**
 * Legacy import integration tests.
 *
 * The import must be safe: a dry run first, an explicit confirmation, a
 * backup before anything changes, and an idempotent apply.
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as register } from '../../functions/api/v1/auth/register.js';
import { onRequest as importData } from '../../functions/api/v1/me/import.js';
import { onRequest as exportData } from '../../functions/api/v1/me/export.js';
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

async function makeUser(email = 'a@b.co') {
  const res = await register(
    apiRequest('/auth/register', { method: 'POST', body: { email, password: 'longenough1' } }),
    testEnv(),
    ctx(),
  );
  return { cookie: cookieHeader(res), csrf: csrfFrom(res) };
}

/** A legacy v7 payload referencing the fixture catalogue. */
function legacyPayload() {
  return {
    version: 7,
    createdAt: 1_700_000_000_000,
    labs: {
      'sqli-1': {
        status: 'solved',
        attempts: 2,
        hints: 1,
        time: 900,
        score: 82,
        bestScore: 82,
        startedAt: 1_700_000_000_000,
        solvedAt: 1_700_000_090_000,
        notes: { observations: 'I tried UNION SELECT and it worked.' },
        log: [{ t: '10:00', m: 'Session started' }],
        hintLog: [{ at: 1_700_000_030_000, label: 'DIRECTION' }],
      },
      'gone-lab': { status: 'solved', score: 70 },
    },
    vulnerabilities: {
      sqli: {
        conceptRead: true,
        checks: [{ at: 1_700_000_100_000, score: 80, passed: true }],
        mastered: false,
        masteredAt: null,
        writeupIds: [],
      },
    },
    attempts: [
      {
        labId: 'sqli-1',
        vk: 'sqli',
        time: 900,
        hints: 1,
        score: 82,
        practiceMode: 'intermediate',
        createdAt: 1_700_000_090_000,
      },
    ],
    reviews: [{ id: 'rv_sqli_2026-01-05', vk: 'sqli', due: '2026-01-05', type: 'knowledge_check', status: 'scheduled' }],
    writeups: [{ id: 'w1', title: 'My SQLi writeup', vk: 'sqli', body: { what: 'union select' }, tags: ['sqli'] }],
    history: [{ t: 1_700_000_090_000, type: 'solved', labId: 'sqli-1', label: 'Solved SQLi login bypass' }],
    preferences: { goals: ['sqli'], hiddenGems: true, dailyGoalMinutes: 45, autoStartTimer: true, showHints: false },
    heat: { '2026-01-01': 42.5 },
    blind: { attempts: [], recent: [], lastTargetId: null },
    workbench: { bookmarks: [{ url: 'https://example.com/notes', title: 'My notes' }], tabs: [] },
    cli: { history: ['status'], open: false },
  };
}

describe('legacy import', () => {
  it('returns a dry-run report without writing anything', async () => {
    const user = await makeUser();
    const res = await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload: legacyPayload() },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(200);
    const body = await json<{ mode: string; counts: Record<string, number>; skipped: { kind: string }[] }>(res);
    expect(body.mode).toBe('dry_run');
    expect(body.counts.labs).toBe(1);
    expect(body.counts.attempts).toBe(1);
    expect(body.counts.reviews).toBe(1);
    expect(body.counts.writeups).toBe(1);
    // The unknown lab is reported, not silently dropped.
    expect(body.skipped.some((s) => s.kind === 'unknown_lab_id')).toBe(true);

    const rows = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM user_lab_progress').first<{ n: number }>();
    expect(Number(rows?.n)).toBe(0);
  });

  it('rejects a payload that is not a backup', async () => {
    const user = await makeUser();
    const res = await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload: { nonsense: true } },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(400);
  });

  it('imports the data and reconciles the counts', async () => {
    const user = await makeUser();
    const res = await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload: legacyPayload(), confirm: true },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(200);
    const body = await json<{ mode: string; backupId: string; reconciliation: { labs: { imported: number } } }>(res);
    expect(body.mode).toBe('import');
    expect(body.reconciliation.labs.imported).toBe(1);
    expect(body.backupId).not.toBe('');

    const lab = await testEnv().DB.prepare('SELECT status, score, time_seconds FROM user_lab_progress WHERE lab_id = ?')
      .bind('sqli-1')
      .first<{ status: string; score: number; time_seconds: number }>();
    expect(lab?.status).toBe('solved');
    expect(lab?.score).toBe(82);
    expect(lab?.time_seconds).toBe(900);

    const note = await testEnv().DB.prepare('SELECT observations FROM user_notes WHERE lab_id = ?')
      .bind('sqli-1')
      .first<{ observations: string }>();
    expect(note?.observations).toBe('I tried UNION SELECT and it worked.');

    const hint = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM hint_events').first<{ n: number }>();
    expect(Number(hint?.n)).toBe(1);

    const writeup = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM writeups').first<{ n: number }>();
    expect(Number(writeup?.n)).toBe(1);

    const heat = await testEnv().DB.prepare('SELECT minutes FROM practice_heat WHERE practice_date = ?')
      .bind('2026-01-01')
      .first<{ minutes: number }>();
    expect(heat?.minutes).toBe(42.5);
  });

  it('is idempotent — a second import creates no new rows', async () => {
    const user = await makeUser();
    const body = { payload: legacyPayload(), confirm: true };
    await importData(apiRequest('/me/import', { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }), testEnv(), ctx());
    await importData(apiRequest('/me/import', { method: 'POST', cookie: user.cookie, headers: { 'X-CSRF-Token': user.csrf }, body }), testEnv(), ctx());

    for (const table of ['user_lab_progress', 'user_notes', 'practice_attempts', 'scheduled_reviews', 'writeups', 'activity_events', 'practice_heat', 'hint_events']) {
      const row = await testEnv().DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
      expect(Number(row?.n), table).toBeLessThanOrEqual(1);
    }
  });

  it('writes a backup before changing anything', async () => {
    const user = await makeUser();
    await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload: legacyPayload(), confirm: true },
      }),
      testEnv(),
      ctx(),
    );
    const backup = await testEnv().DB.prepare('SELECT COUNT(*) AS n FROM user_backups').first<{ n: number }>();
    expect(Number(backup?.n)).toBe(1);
  });

  it('imports a legacy cmc_labos_v1 payload', async () => {
    const user = await makeUser();
    const res = await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: {
          confirm: true,
          payload: {
            labs: { 'sqli-1': { status: 'solved', attempts: 1, hints: 0, time: 300, score: 60, note: 'legacy note' } },
            vuln: { sqli: { learnRead: true, knowScore: 70, knowPassed: true, mastered: false } },
            reviews: [{ vk: 'sqli', due: '2026-02-01' }],
            heat: { '2026-01-15': 20 },
            hiddenGems: true,
            lastPlatform: 'portswigger',
          },
        },
      }),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(200);

    const note = await testEnv().DB.prepare('SELECT observations FROM user_notes WHERE lab_id = ?')
      .bind('sqli-1')
      .first<{ observations: string }>();
    expect(note?.observations).toBe('legacy note');

    const vuln = await testEnv().DB.prepare('SELECT concept_read FROM user_vulnerability_progress WHERE vulnerability_id = ?')
      .bind('sqli')
      .first<{ concept_read: number }>();
    expect(Number(vuln?.concept_read)).toBe(1);
  });

  it('imports a running session as paused', async () => {
    const user = await makeUser();
    const payload = legacyPayload();
    (payload as unknown as Record<string, unknown>)['currentSession'] = {
      labId: 'sqli-1',
      practiceMode: 'blind',
      startedAt: 1_700_000_000_000,
      accumulated: 120,
      running: true,
      tickStart: 1_700_000_060_000,
    };

    await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload, confirm: true },
      }),
      testEnv(),
      ctx(),
    );

    const session = await testEnv().DB.prepare('SELECT status, accumulated_seconds, running_since FROM practice_sessions LIMIT 1')
      .first<{ status: string; accumulated_seconds: number; running_since: string | null }>();
    expect(session?.status).toBe('paused');
    expect(session?.accumulated_seconds).toBe(120);
    expect(session?.running_since).toBeNull();
  });
});

describe('export', () => {
  it('round-trips: export, re-import, and the data is unchanged', async () => {
    const user = await makeUser();
    await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: user.cookie,
        headers: { 'X-CSRF-Token': user.csrf },
        body: { payload: legacyPayload(), confirm: true },
      }),
      testEnv(),
      ctx(),
    );

    const exported = await exportData(apiRequest('/me/export', { cookie: user.cookie }), testEnv(), ctx());
    expect(exported.status).toBe(200);
    const data = await json<Record<string, unknown>>(exported);

    // Re-import the export into a second account and compare.
    const second = await makeUser('second@example.com');
    await importData(
      apiRequest('/me/import', {
        method: 'POST',
        cookie: second.cookie,
        headers: { 'X-CSRF-Token': second.csrf },
        body: { payload: data, confirm: true },
      }),
      testEnv(),
      ctx(),
    );

    const first = await progress(apiRequest('/me/progress', { cookie: user.cookie }), testEnv(), ctx());
    const secondProgress = await progress(apiRequest('/me/progress', { cookie: second.cookie }), testEnv(), ctx());
    const a = await json<{ progress: { labs: Record<string, unknown> } }>(first);
    const b = await json<{ progress: { labs: Record<string, unknown> } }>(secondProgress);
    expect(JSON.stringify(b.progress.labs)).toBe(JSON.stringify(a.progress.labs));
  });

  it('sets a download filename', async () => {
    const user = await makeUser();
    const res = await exportData(apiRequest('/me/export', { cookie: user.cookie }), testEnv(), ctx());
    expect(res.headers.get('Content-Disposition')).toContain('solo-web-vuln-os-');
  });
});
