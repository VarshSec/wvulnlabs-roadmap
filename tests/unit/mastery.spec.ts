/**
 * Mastery engine tests.
 *
 * The mastery rules are the heart of the application: a vulnerability cannot
 * be mastered on practical evidence alone. These tests pin the gating rules.
 */

import { describe, expect, it } from 'vitest';
import { computeMastery, MASTERY_WEIGHTS } from '../../shared/engine/mastery.js';
import { makeCatalog, makeProgress, solve } from './fixtures.js';

function ctx() {
  return { catalog: makeCatalog(), progress: makeProgress() };
}

describe('mastery engine', () => {
  it('uses the documented weights', () => {
    expect(MASTERY_WEIGHTS).toEqual({
      concept: 15,
      guided: 15,
      practical: 30,
      blind: 25,
      explanation: 10,
      retention: 5,
    });
  });

  it('starts at zero for a user with no evidence', () => {
    const c = ctx();
    const m = computeMastery(c, 'sqli');
    expect(m).not.toBeNull();
    expect(m!.score).toBe(0);
    expect(m!.mastered).toBe(false);
    expect(m!.bars).toEqual({
      concept: 0,
      guided: 0,
      practical: 0,
      blind: 0,
      explanation: 0,
      retention: 0,
    });
  });

  it('returns null for an unknown vulnerability', () => {
    expect(computeMastery(ctx(), 'does-not-exist')).toBeNull();
  });

  it('credits the concept bar only when the briefing was read', () => {
    const c = ctx();
    expect(computeMastery(c, 'sqli')!.bars.concept).toBe(0);
    c.progress.vulnerabilities['sqli'] = {
      conceptRead: true,
      checks: [],
      mastered: false,
      masteredAt: null,
      writeupIds: [],
    };
    expect(computeMastery(c, 'sqli')!.bars.concept).toBe(100);
  });

  it('requires two guided labs before the guided bar can reach 100', () => {
    const c = ctx();
    solve(c.progress, 'g1');
    // One of two guided labs → 50%.
    expect(computeMastery(c, 'sqli')!.bars.guided).toBe(50);
    solve(c.progress, 'g2');
    expect(computeMastery(c, 'sqli')!.bars.guided).toBe(100);
  });

  it('requires three intermediate labs before the practical bar can reach 100', () => {
    const c = ctx();
    solve(c.progress, 'i1');
    expect(computeMastery(c, 'sqli')!.bars.practical).toBe(33);
    solve(c.progress, 'i2');
    expect(computeMastery(c, 'sqli')!.bars.practical).toBe(67);
    solve(c.progress, 'i3');
    expect(computeMastery(c, 'sqli')!.bars.practical).toBe(100);
  });

  it('does not grant mastery while a requirement is unmet', () => {
    const c = ctx();
    c.progress.vulnerabilities['sqli'] = {
      conceptRead: true,
      checks: [],
      mastered: false,
      masteredAt: null,
      writeupIds: [],
    };
    solve(c.progress, 'g1');
    solve(c.progress, 'g2');
    solve(c.progress, 'i1');
    solve(c.progress, 'i2');
    solve(c.progress, 'i3');
    solve(c.progress, 'b1');

    const m = computeMastery(c, 'sqli')!;
    expect(m.bars.guided).toBe(100);
    expect(m.bars.practical).toBe(100);
    expect(m.bars.blind).toBe(100);
    // Explanation and retention are still missing.
    expect(m.reqs.explanation).toBe(false);
    expect(m.reqs.retention).toBe(false);
    expect(m.mastered).toBe(false);
    expect(m.missing).toContain('pass a knowledge check');
    expect(m.missing).toContain('complete one review');
  });

  it('grants mastery once every requirement is met', () => {
    const c = ctx();
    c.progress.vulnerabilities['sqli'] = {
      conceptRead: true,
      checks: [{ at: 1, score: 100, passed: true }],
      mastered: false,
      masteredAt: null,
      writeupIds: ['w1'],
    };
    solve(c.progress, 'g1');
    solve(c.progress, 'g2');
    solve(c.progress, 'i1');
    solve(c.progress, 'i2');
    solve(c.progress, 'i3');
    solve(c.progress, 'b1');
    c.progress.reviews.push({
      id: 'rv_sqli_1',
      vk: 'sqli',
      due: '2026-01-01',
      type: 'knowledge_check',
      labId: null,
      status: 'completed',
      createdAt: 1,
      completedAt: 2,
    });

    const m = computeMastery(c, 'sqli')!;
    expect(m.reqs.explanation).toBe(true);
    expect(m.reqs.retention).toBe(true);
    expect(m.mastered).toBe(true);
    expect(m.score).toBeGreaterThanOrEqual(80);
    expect(m.missing).toEqual([]);
  });

  it('flags hint dependency as a blocker', () => {
    const c = ctx();
    solve(c.progress, 'g1', { hints: 3 });
    solve(c.progress, 'g2', { hints: 3 });
    const m = computeMastery(c, 'sqli')!;
    expect(m.hintHeavy).toBe(true);
    expect(m.reqs.noHintDep).toBe(false);
    expect(m.missing).toContain('reduce hint dependency');
  });

  it('computes the average score of the solved labs', () => {
    const c = ctx();
    solve(c.progress, 'g1', { score: 70 });
    solve(c.progress, 'g2', { score: 90 });
    expect(computeMastery(c, 'sqli')!.avgScore).toBe(80);
  });
});
