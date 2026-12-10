/**
 * Weakness engine tests.
 *
 * A weakness must always be evidence-backed: no attempts, no weakness.
 */

import { describe, expect, it } from 'vitest';
import { detectWeaknesses, WEAK_CATEGORIES } from '../../shared/engine/weakness.js';
import { makeCatalog, makeProgress, solve } from './fixtures.js';

function ctx() {
  return { catalog: makeCatalog(), progress: makeProgress() };
}

describe('weakness engine', () => {
  it('reports nothing for a user with no attempts', () => {
    expect(detectWeaknesses(ctx())).toEqual([]);
  });

  it('detects a blind-solving weakness when the guided tier is cleared but no blind lab is solved', () => {
    const c = ctx();
    solve(c.progress, 'g1');
    solve(c.progress, 'g2');
    const weaknesses = detectWeaknesses(c);
    const blind = weaknesses.find((w) => w.cat === 'blind');
    expect(blind).toBeDefined();
    expect(blind!.severity).toBe('high');
    expect(blind!.why).toContain('cannot identify it on an unlabelled target');
    expect(blind!.actions.length).toBeGreaterThan(0);
  });

  it('detects a discovery weakness when hint use is high across several solves', () => {
    const c = ctx();
    solve(c.progress, 'g1', { hints: 4 });
    solve(c.progress, 'g2', { hints: 4 });
    const weaknesses = detectWeaknesses(c);
    const discovery = weaknesses.find((w) => w.cat === 'discovery');
    expect(discovery).toBeDefined();
    expect(discovery!.why).toContain('Heavy hint dependency');
  });

  it('does not report a blind weakness once a blind lab is solved', () => {
    const c = ctx();
    solve(c.progress, 'g1');
    solve(c.progress, 'g2');
    solve(c.progress, 'b1');
    const weaknesses = detectWeaknesses(c);
    expect(weaknesses.find((w) => w.cat === 'blind')).toBeUndefined();
  });

  it('sorts by severity, then by average score', () => {
    const c = ctx();
    solve(c.progress, 'g1', { hints: 4 });
    solve(c.progress, 'g2', { hints: 4 });
    const weaknesses = detectWeaknesses(c);
    const order = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < weaknesses.length; i++) {
      expect(order[weaknesses[i - 1]!.severity]!).toBeLessThanOrEqual(order[weaknesses[i]!.severity]!);
    }
  });

  it('carries the supporting statistics', () => {
    const c = ctx();
    solve(c.progress, 'g1', { score: 60 });
    solve(c.progress, 'g2', { score: 80 });
    const weaknesses = detectWeaknesses(c);
    const w = weaknesses[0]!;
    expect(w.stats.solved).toBe(2);
    expect(w.stats.attempted).toBe(2);
    expect(w.stats.avgScore).toBe(70);
  });

  it('labels every category', () => {
    expect(WEAK_CATEGORIES['blind']).toBe('Blind-solving weakness');
    expect(WEAK_CATEGORIES['discovery']).toBe('Discovery weakness');
    expect(Object.keys(WEAK_CATEGORIES).length).toBeGreaterThanOrEqual(9);
  });
});
