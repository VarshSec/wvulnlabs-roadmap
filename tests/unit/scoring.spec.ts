/**
 * Scoring engine tests.
 *
 * These assert the exact behaviour of the original application's
 * `scoringEngine` (source lines 3023-3066), which was ported unchanged.
 */

import { describe, expect, it } from 'vitest';
import { computeScore, notesEvidenceScore, verdict } from '../../shared/engine/scoring.js';
import { makeLab } from './fixtures.js';

const lab = makeLab({ id: 'l1', type: 'intermediate', estimatedMinutes: 30 });

describe('scoring engine', () => {
  it('caps an intermediate solve at 96 because independence starts at 84', () => {
    // The independence base per tier is guided 72 / intermediate 84 / blind 100.
    // With every other part at 100, an intermediate solve therefore tops out
    // at 84*0.24 + 76*0.76 = 96.
    const result = computeScore(
      lab,
      {
        time: 600,
        hints: 0,
        notes: {
          observations: 'x'.repeat(60),
          requests: 'y'.repeat(30),
          payloads: 'z'.repeat(30),
          evidence: 'w'.repeat(40),
          endpoints: 'e'.repeat(20),
        },
      },
      { found: true, rootcause: true, surface: true, method: true, payload: true, impact: true, why: 'y'.repeat(60) },
    );
    expect(result.total).toBe(96);
    expect(result.parts.time).toBe(100);
    expect(result.parts.hints).toBe(100);
    expect(result.parts.evidence).toBe(100);
    expect(result.parts.explanation).toBe(100);
    expect(result.parts.independence).toBe(84);
  });

  it('reaches 100 in blind mode', () => {
    const blind = makeLab({ id: 'b1', type: 'blind', estimatedMinutes: 30 });
    const result = computeScore(
      blind,
      {
        time: 600,
        hints: 0,
        notes: {
          observations: 'x'.repeat(60),
          requests: 'y'.repeat(30),
          payloads: 'z'.repeat(30),
          evidence: 'w'.repeat(40),
          endpoints: 'e'.repeat(20),
        },
      },
      { found: true, rootcause: true, surface: true, method: true, payload: true, impact: true, why: 'y'.repeat(60) },
    );
    expect(result.total).toBe(100);
    expect(result.parts.independence).toBe(100);
  });

  it('penalises time overrun but never below 35', () => {
    const twice = computeScore(lab, { time: 3600, hints: 0 });
    const fourTimes = computeScore(lab, { time: 7200, hints: 0 });
    expect(twice.parts.time).toBe(45);
    expect(fourTimes.parts.time).toBe(35);
  });

  it('penalises each hint by 18 points', () => {
    expect(computeScore(lab, { time: 60, hints: 0 }).parts.hints).toBe(100);
    expect(computeScore(lab, { time: 60, hints: 1 }).parts.hints).toBe(82);
    expect(computeScore(lab, { time: 60, hints: 3 }).parts.hints).toBe(46);
    expect(computeScore(lab, { time: 60, hints: 10 }).parts.hints).toBe(0);
  });

  it('penalises hints more heavily in blind mode', () => {
    const blind = makeLab({ id: 'b1', type: 'blind', estimatedMinutes: 30 });
    const intermediate = computeScore(lab, { time: 60, hints: 2 }).parts.independence;
    const blindScore = computeScore(blind, { time: 60, hints: 2 }).parts.independence;
    expect(intermediate).toBe(54);
    expect(blindScore).toBe(56);
  });

  it('scores the reflection depth', () => {
    const none = computeScore(lab, { time: 60, hints: 0 }, {});
    const full = computeScore(
      lab,
      { time: 60, hints: 0 },
      { found: true, rootcause: true, surface: true, method: true },
    );
    expect(none.parts.discovery).toBe(0);
    expect(full.parts.discovery).toBe(100);
  });

  it('scores the explanation by length', () => {
    const short = computeScore(lab, { time: 60, hints: 0 }, { why: 'too short' });
    const medium = computeScore(lab, { time: 60, hints: 0 }, { why: 'y'.repeat(20) });
    const long = computeScore(lab, { time: 60, hints: 0 }, { why: 'y'.repeat(50) });
    expect(short.parts.explanation).toBe(35);
    expect(medium.parts.explanation).toBe(70);
    expect(long.parts.explanation).toBe(100);
  });

  it('never produces a score outside 0-100', () => {
    const terrible = computeScore(
      lab,
      { time: 999999, hints: 99, notes: {} },
      { why: '' },
    );
    expect(terrible.total).toBeGreaterThanOrEqual(0);
    expect(terrible.total).toBeLessThanOrEqual(100);
  });

  it('bands the verdict', () => {
    expect(verdict(95).label).toBe('EXCEPTIONAL');
    expect(verdict(80).label).toBe('STRONG');
    expect(verdict(65).label).toBe('ACCEPTABLE');
    expect(verdict(20).label).toBe('NEEDS WORK');
  });
});

describe('notes evidence rubric', () => {
  it('awards points per populated field', () => {
    expect(notesEvidenceScore({ time: 0, hints: 0, notes: {} })).toBe(0);
    expect(
      notesEvidenceScore({
        time: 0,
        hints: 0,
        notes: { observations: 'x'.repeat(50), requests: 'y'.repeat(30) },
      }),
    ).toBe(40);
    expect(
      notesEvidenceScore({
        time: 0,
        hints: 0,
        notes: {
          observations: 'x'.repeat(50),
          requests: 'y'.repeat(30),
          payloads: 'z'.repeat(30),
          endpoints: 'e'.repeat(20),
          evidence: 'w'.repeat(40),
        },
      }),
    ).toBe(100);
  });

  it('does not award points for fields that are only just long enough', () => {
    expect(
      notesEvidenceScore({ time: 0, hints: 0, notes: { observations: 'x'.repeat(40) } }),
    ).toBe(0);
    expect(
      notesEvidenceScore({ time: 0, hints: 0, notes: { observations: 'x'.repeat(41) } }),
    ).toBe(20);
  });
});
