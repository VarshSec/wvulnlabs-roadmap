/**
 * Legacy state conversion tests.
 *
 * These pin the behaviour of the original application's `migrateState()` and
 * `fromLegacy()` (source lines 2873-2938), which the D1 importer reproduces
 * exactly. The repair rules matter: a legacy user must not lose their notes
 * because of a shape difference.
 */

import { describe, expect, it } from 'vitest';
import {
  blankNotes,
  detectShape,
  fromLegacy,
  migrateState,
  normalisePayload,
  planImport,
  STATE_VERSION,
} from '../../functions/lib/migration/legacy.js';

describe('state shape detection', () => {
  it('detects the current v7 shape', () => {
    expect(detectShape({ labs: {}, vulnerabilities: {} })).toBe('wvlabos_state_v1');
  });

  it('detects the legacy cmc_labos_v1 shape', () => {
    expect(detectShape({ vuln: {}, labs: {} })).toBe('cmc_labos_v1');
  });

  it('rejects anything else', () => {
    expect(detectShape(null)).toBe('unknown');
    expect(detectShape('nope')).toBe('unknown');
    expect(detectShape({})).toBe('unknown');
  });
});

describe('migrateState', () => {
  it('returns a fresh state for a non-object', () => {
    const fresh = migrateState(null);
    expect(fresh.version).toBe(STATE_VERSION);
    expect(fresh.labs).toEqual({});
  });

  it('moves a legacy string note into notes.observations', () => {
    const migrated = migrateState({
      labs: { 'sqli-2': { status: 'solved', note: 'my observations' } },
    });
    const rec = (migrated.labs as Record<string, Record<string, unknown>>)['sqli-2']!;
    expect(rec.note).toBeUndefined();
    expect((rec.notes as Record<string, unknown>).observations).toBe('my observations');
  });

  it('does not overwrite existing observations with the legacy note', () => {
    const migrated = migrateState({
      labs: { 'sqli-2': { note: 'legacy note', notes: { observations: 'kept' } } },
    });
    const rec = (migrated.labs as Record<string, Record<string, unknown>>)['sqli-2']!;
    expect((rec.notes as Record<string, unknown>).observations).toBe('kept');
  });

  it('creates missing notes, hintLog and log arrays', () => {
    const migrated = migrateState({ labs: { a: {} } });
    const rec = (migrated.labs as Record<string, Record<string, unknown>>).a!;
    expect(rec.notes).toEqual(blankNotes());
    expect(rec.hintLog).toEqual([]);
    expect(rec.log).toEqual([]);
  });

  it('repairs non-object collections', () => {
    const migrated = migrateState({
      attempts: 'nope',
      reviews: { a: 1 },
      history: 'x',
      labs: 'not an object',
      vulnerabilities: 42,
      mastery: 'x',
      weaknesses: 'x',
      writeups: 3,
    });
    expect(migrated.attempts).toEqual([]);
    expect(migrated.reviews).toEqual([]);
    expect(migrated.history).toEqual([]);
    expect(migrated.labs).toEqual({});
    expect(migrated.vulnerabilities).toEqual({});
    expect(migrated.mastery).toEqual({});
    expect(migrated.weaknesses).toEqual({});
    expect(migrated.writeups).toEqual({});
  });

  it('preserves an array-valued collection, exactly as the original does', () => {
    // The original's repair is `typeof out[k] !== 'object'`, so an array is
    // left alone. `writeups` is an array in the real state shape, and
    // replacing it with `{}` would silently discard every writeup.
    const migrated = migrateState({ writeups: [{ id: 'w1', title: 'A writeup' }] });
    expect(Array.isArray(migrated.writeups)).toBe(true);
    expect((migrated.writeups as { id: string }[])[0]!.id).toBe('w1');
  });

  it('repairs the blind, workbench and cli sub-objects', () => {
    const migrated = migrateState({ blind: 'x', workbench: 1, cli: 'y' });
    expect(migrated.blind).toEqual({ attempts: [], recent: [], lastTargetId: null });
    expect((migrated.workbench as Record<string, unknown>).bookmarks).toEqual([]);
    expect((migrated.workbench as Record<string, unknown>).tabs).toEqual([]);
    expect((migrated.cli as Record<string, unknown>).history).toEqual([]);
  });

  it('back-fills the practice mode on older attempts', () => {
    const migrated = migrateState({
      attempts: [{ blind: true }, { practiceType: 'GUIDED' }, { practiceType: 'BLIND' }, { practiceType: 'X' }],
    });
    const attempts = migrated.attempts as Record<string, unknown>[];
    expect(attempts[0]!.practiceMode).toBe('blind');
    expect(attempts[1]!.practiceMode).toBe('guided');
    expect(attempts[2]!.practiceMode).toBe('blind');
    expect(attempts[3]!.practiceMode).toBe('intermediate');
  });

  it('stamps the current version', () => {
    expect(migrateState({ version: 3 }).version).toBe(STATE_VERSION);
  });
});

describe('fromLegacy', () => {
  it('maps the legacy lab fields', () => {
    const state = fromLegacy({
      labs: {
        'sqli-2': {
          status: 'solved',
          attempts: 2,
          hints: 1,
          time: 900,
          score: 77,
          startedAt: 111,
          solvedAt: 222,
          blindRevealed: true,
          log: [{ t: '10:00', m: 'Session started' }],
          note: 'legacy note',
        },
      },
    });
    const rec = (state.labs as Record<string, Record<string, unknown>>)['sqli-2']!;
    expect(rec.status).toBe('solved');
    expect(rec.attempts).toBe(2);
    expect(rec.hints).toBe(1);
    expect(rec.time).toBe(900);
    expect(rec.score).toBe(77);
    expect(rec.bestScore).toBe(77);
    expect(rec.startedAt).toBe(111);
    expect(rec.solvedAt).toBe(222);
    expect(rec.blindRevealed).toBe(true);
    expect((rec.notes as Record<string, unknown>).observations).toBe('legacy note');
  });

  it('maps the legacy vulnerability fields', () => {
    const state = fromLegacy({
      vuln: {
        sqli: { learnRead: true, knowScore: 80, knowPassed: true, mastered: false, masteredAt: null },
      },
    });
    const rec = (state.vulnerabilities as Record<string, Record<string, unknown>>).sqli!;
    expect(rec.conceptRead).toBe(true);
    expect(rec.mastered).toBe(false);
    expect((rec.checks as unknown[]).length).toBe(1);
    expect((rec.checks as Record<string, unknown>[])[0]!.score).toBe(80);
  });

  it('maps the legacy reviews and generates stable ids', () => {
    const state = fromLegacy({
      reviews: [{ vk: 'sqli', due: '2026-01-05', labId: null }],
    });
    const reviews = state.reviews as Record<string, unknown>[];
    expect(reviews.length).toBe(1);
    expect(reviews[0]!.id).toBe('rv_sqli_2026-01-05');
    expect(reviews[0]!.status).toBe('scheduled');
  });

  it('copies the legacy preferences and heat', () => {
    const state = fromLegacy({ hiddenGems: true, lastPlatform: 'dvwa', heat: { '2026-01-01': 30 } });
    const prefs = state.preferences as Record<string, unknown>;
    expect(prefs.hiddenGems).toBe(true);
    expect(prefs.lastPlatform).toBe('dvwa');
    expect(state.heat).toEqual({ '2026-01-01': 30 });
  });
});

describe('normalisePayload', () => {
  it('normalises a legacy payload into the v7 shape', () => {
    const { state, shape } = normalisePayload({ vuln: { sqli: { learnRead: true } }, labs: {} });
    expect(shape).toBe('cmc_labos_v1');
    expect(state.version).toBe(STATE_VERSION);
    expect((state.vulnerabilities as Record<string, unknown>).sqli).toBeDefined();
  });
});

describe('import plan', () => {
  const known = {
    labs: new Set(['sqli-2', 'xss-1']),
    vulnerabilities: new Set(['sqli', 'xss']),
  };

  it('maps labs, notes, attempts and reviews', () => {
    const { state } = normalisePayload({
      labs: {
        'sqli-2': {
          status: 'solved',
          attempts: 1,
          hints: 2,
          time: 600,
          score: 80,
          notes: { observations: 'note text' },
        },
      },
      vulnerabilities: { sqli: { conceptRead: true } },
      attempts: [{ labId: 'sqli-2', vk: 'sqli', time: 600, hints: 2 }],
      reviews: [{ id: 'rv_sqli_2026-01-05', vk: 'sqli', due: '2026-01-05', type: 'knowledge_check' }],
    });

    const plan = planImport(state, known, 'wvlabos_state_v1');
    expect(plan.counts.labs).toBe(1);
    expect(plan.counts.notes).toBe(1);
    expect(plan.counts.attempts).toBe(1);
    expect(plan.counts.reviews).toBe(1);
    expect(plan.rows.labProgress[0]!.labId).toBe('sqli-2');
    expect(plan.rows.labProgress[0]!.score).toBe(80);
    expect(plan.rows.notes[0]!.notes.observations).toBe('note text');
    expect(plan.skipped).toEqual([]);
  });

  it('reports an unknown lab id instead of discarding it', () => {
    const { state } = normalisePayload({ labs: { 'gone-1': { status: 'solved' } } });
    const plan = planImport(state, known, 'wvlabos_state_v1');
    expect(plan.rows.labProgress).toHaveLength(0);
    expect(plan.skipped).toEqual([
      { kind: 'unknown_lab_id', id: 'gone-1', reason: 'not in catalogue' },
    ]);
  });

  it('clamps an out-of-range score and flags it', () => {
    const { state } = normalisePayload({ labs: { 'sqli-2': { score: 140 } } });
    const plan = planImport(state, known, 'wvlabos_state_v1');
    expect(plan.rows.labProgress[0]!.score).toBe(100);
    expect(plan.warnings.some((w) => w.kind === 'legacy_score_out_of_range')).toBe(true);
  });

  it('imports a running session as paused, with no invented elapsed time', () => {
    const { state } = normalisePayload({
      labs: { 'sqli-2': {} },
      currentSession: {
        labId: 'sqli-2',
        practiceMode: 'blind',
        startedAt: 1_700_000_000_000,
        accumulated: 120,
        running: true,
        tickStart: 1_700_000_060_000,
      },
    });
    const plan = planImport(state, known, 'wvlabos_state_v1');
    expect(plan.rows.session).not.toBeNull();
    expect(plan.rows.session!.status).toBe('paused');
    expect(plan.rows.session!.accumulatedSeconds).toBe(120);
  });

  it('generates deterministic attempt ids so a re-import is idempotent', () => {
    const payload = {
      labs: {},
      attempts: [{ labId: 'sqli-2', vk: 'sqli', time: 60, createdAt: 1_700_000_000_000 }],
    };
    const a = planImport(normalisePayload(payload).state, known, 'wvlabos_state_v1');
    const b = planImport(normalisePayload(payload).state, known, 'wvlabos_state_v1');
    expect(a.rows.attempts[0]!.clientAttemptId).toBe(b.rows.attempts[0]!.clientAttemptId);
  });

  it('reports an unknown vulnerability on a review', () => {
    const { state } = normalisePayload({
      labs: {},
      reviews: [{ id: 'rv_x', vk: 'gone', due: '2026-01-05' }],
    });
    const plan = planImport(state, known, 'wvlabos_state_v1');
    expect(plan.rows.reviews).toHaveLength(0);
    expect(plan.skipped.some((s) => s.kind === 'unknown_vulnerability_key')).toBe(true);
  });
});
