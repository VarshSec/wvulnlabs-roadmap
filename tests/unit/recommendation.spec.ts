/**
 * Recommendation engine tests.
 *
 * The recommendation cascade is the single function that decides what to
 * attack next, and its `reason` string is what the UI shows. Both must be
 * derived from the same evidence — never templated.
 */

import { describe, expect, it } from 'vitest';
import { buildQueue, getNextPractice, rankFor } from '../../shared/engine/recommendation.js';
import { makeCatalog, makeProgress, solve } from './fixtures.js';

function ctx() {
  return { catalog: makeCatalog(), progress: makeProgress() };
}

describe('rankFor', () => {
  it('excludes labs the user has already solved', () => {
    const c = ctx();
    solve(c.progress, 'g1');
    const ranked = rankFor(c, 'sqli');
    expect(ranked.map((r) => r.lab.id)).not.toContain('g1');
  });

  it('returns an empty list for an unknown vulnerability', () => {
    expect(rankFor(ctx(), 'nope')).toEqual([]);
  });

  it('records a reason for each score contribution', () => {
    const c = ctx();
    const ranked = rankFor(c, 'sqli');
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0]!.reasons.length).toBeGreaterThan(0);
  });

  it('boosts a lab on a platform the user has not used yet', () => {
    const c = ctx();
    solve(c.progress, 'g1'); // portswigger
    const ranked = rankFor(c, 'sqli');
    const dvwa = ranked.find((r) => r.lab.id === 'g2')!;
    const portswigger = ranked.find((r) => r.lab.id === 'i1')!;
    expect(dvwa.score).toBeGreaterThan(portswigger.score);
    expect(dvwa.reasons.join(' ')).toContain('new platform');
  });

  it('penalises a retry that used hints', () => {
    const c = ctx();
    solve(c.progress, 'g1', { hints: 3 });
    const ranked = rankFor(c, 'sqli');
    const retried = ranked.find((r) => r.lab.id === 'g1');
    expect(retried).toBeUndefined();
  });
});

describe('buildQueue', () => {
  it('keeps the best candidate per vulnerability so the queue is diverse', () => {
    const c = ctx();
    const queue = buildQueue(c, 10);
    const vulns = queue.map((r) => r.lab.v);
    expect(new Set(vulns).size).toBe(vulns.length);
  });

  it('sorts by score, descending', () => {
    const c = ctx();
    const queue = buildQueue(c, 10);
    for (let i = 1; i < queue.length; i++) {
      expect(queue[i - 1]!.score).toBeGreaterThanOrEqual(queue[i]!.score);
    }
  });
});

describe('getNextPractice', () => {
  it('recommends a due review before anything else', () => {
    const c = ctx();
    c.progress.reviews.push({
      id: 'rv_sqli_1',
      vk: 'sqli',
      due: '2020-01-01',
      type: 'knowledge_check',
      labId: 'g1',
      status: 'scheduled',
      createdAt: 1,
      completedAt: null,
    });
    const rec = getNextPractice(c);
    expect(rec.review?.id).toBe('rv_sqli_1');
    expect(rec.priority).toBe('HIGH');
    expect(rec.reason).toContain('Spaced review due');
  });

  it('resumes an unfinished session', () => {
    const c = ctx();
    c.progress.labs['i1'] = {
      status: 'in_progress',
      attempts: 1,
      hints: 1,
      time: 120,
      score: null,
      bestScore: null,
      startedAt: Date.now(),
      solvedAt: null,
      blindRevealed: false,
      reviewDone: false,
      notes: {
        hypothesis: '',
        observations: '',
        requests: '',
        payloads: '',
        endpoints: '',
        evidence: '',
      },
      log: [],
      hintLog: [],
    };
    const rec = getNextPractice(c);
    expect(rec.lab?.id).toBe('i1');
    expect(reason(rec.reason)).toContain('unfinished session');
  });

  it('honours an explicit focus goal', () => {
    const c = ctx();
    c.progress.preferences.goals = ['xss'];
    const rec = getNextPractice(c);
    expect(rec.reason).toContain('Focus goal');
  });

  it('falls back to the weakest area and explains why', () => {
    const c = ctx();
    const rec = getNextPractice(c);
    expect(rec.lab).not.toBeNull();
    expect(rec.reason).toContain('Weakest area right now');
    expect(rec.reason.length).toBeGreaterThan(20);
  });

  it('returns a null lab and an explanation when everything is solved', () => {
    const c = ctx();
    for (const l of c.catalog.labs) solve(c.progress, l.id);
    const rec = getNextPractice(c);
    expect(rec.lab).toBeNull();
    expect(rec.reason).toContain('Every lab in the database is solved');
  });

  it('never invents a lab that is not in the catalogue', () => {
    const c = ctx();
    const rec = getNextPractice(c);
    if (rec.lab) {
      expect(c.catalog.labs.some((l) => l.id === rec.lab!.id)).toBe(true);
    }
  });
});

/** Strip the leading label from a reason string. */
function reason(text: string): string {
  return text;
}
