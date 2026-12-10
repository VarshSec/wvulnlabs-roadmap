/**
 * Mastery engine.
 *
 * Faithful port of `masteryEngine` (source lines 3075-3171).
 *
 * Concept 15 / Guided 15 / Practical 30 / Blind 25 / Explanation 10 / Retention 5.
 * A vulnerability cannot be MASTERED on practical evidence alone — explanation
 * and retention are required.
 */

import type { MasteryBars, MasterySnapshot } from '../types/index.js';
import { type EngineContext, isSolved, labsFor, peekLab, vulnRec } from './context.js';

export const MASTERY_WEIGHTS = {
  concept: 15,
  guided: 15,
  practical: 30,
  blind: 25,
  explanation: 10,
  retention: 5,
} as const;

/** Human-readable remedy for each unmet mastery requirement. */
export const MISSING_REMEDY: Record<string, string> = {
  concept: 'read the briefing',
  guided: 'solve guided labs',
  practical: 'solve practical labs',
  blind: 'solve at least one blind lab',
  explanation: 'pass a knowledge check',
  retention: 'complete one review',
  noHintDep: 'reduce hint dependency',
};

const EMPTY_BARS: MasteryBars = {
  concept: 0,
  guided: 0,
  practical: 0,
  blind: 0,
  explanation: 0,
  retention: 0,
};

/**
 * Compute the mastery snapshot for one vulnerability.
 * Returns null when the vulnerability key is not in the catalogue.
 */
export function computeMastery(ctx: EngineContext, vk: string): MasterySnapshot | null {
  const vuln = ctx.catalog.vulnerabilities.find((v) => v.key === vk);
  if (!vuln) return null;

  const labs = labsFor(ctx, vk);
  const vr = vulnRec(ctx, vk);
  const byType = (t: string) => labs.filter((l) => l.type === t);
  const solved = (id: string) => isSolved(ctx, id);
  const cnt = (arr: typeof labs) => arr.filter((l) => solved(l.id)).length;

  const guided = byType('guided');
  const inter = byType('intermediate');
  const blind = labs.filter((l) => l.type === 'blind' || peekLab(ctx, l.id)?.status === 'solved');
  const second = byType('second').concat(byType('ctf')).concat(byType('local'));

  const gN = cnt(guided);
  const iN = cnt(inter);
  const bN = cnt(blind);
  const sN = cnt(second);

  const need = (t: typeof labs, cap: number) => (t.length ? Math.min(t.length, cap) : 0);
  const gNeed = need(guided, 2);
  const iNeed = need(inter, 3);
  const sNeed = Math.min(second.length, 1);

  const hintTotal = labs.reduce((s, l) => s + (peekLab(ctx, l.id)?.hints ?? 0), 0);
  const solvedLabs = labs.filter((l) => solved(l.id));
  const hintHeavy = solvedLabs.length > 0 && hintTotal / solvedLabs.length >= 2;

  const scores = solvedLabs.map((l) => peekLab(ctx, l.id)?.score).filter((n): n is number => typeof n === 'number');
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  const bars: MasteryBars = { ...EMPTY_BARS };
  bars.concept = vr.conceptRead ? 100 : 0;
  bars.guided = gNeed ? Math.min(100, Math.round((gN / gNeed) * 100)) : inter.length || blind.length ? 100 : 0;
  bars.practical = iNeed
    ? Math.min(100, Math.round((iN / iNeed) * 100))
    : second.length
      ? Math.min(100, Math.round((sN / Math.max(1, sNeed)) * 100))
      : 100;
  bars.blind = blind.length ? Math.min(100, Math.round((bN / Math.max(1, Math.min(blind.length, 1))) * 100)) : 0;

  const checkBest = vr.checks.reduce((m, c) => Math.max(m, c.score || 0), 0);
  bars.explanation = checkBest ? Math.round(checkBest * 0.6 + (vr.writeupIds?.length ? 40 : 0)) : 0;

  const dueRet = ctx.progress.reviews.filter((r) => r.vk === vk && r.status === 'completed').length;
  bars.retention = Math.min(100, dueRet * 34);

  const score = Math.round(
    bars.concept * (MASTERY_WEIGHTS.concept / 100) +
      bars.guided * (MASTERY_WEIGHTS.guided / 100) +
      bars.practical * (MASTERY_WEIGHTS.practical / 100) +
      bars.blind * (MASTERY_WEIGHTS.blind / 100) +
      bars.explanation * (MASTERY_WEIGHTS.explanation / 100) +
      bars.retention * (MASTERY_WEIGHTS.retention / 100),
  );

  const reqs: Record<string, boolean> = {
    concept: bars.concept >= 100,
    guided: bars.guided >= 100,
    practical: bars.practical >= 100,
    blind: blind.length ? bars.blind >= 100 : false,
    explanation: bars.explanation >= 60,
    retention: bars.retention >= 30,
    noHintDep: !hintHeavy,
  };

  const mastered = Object.keys(reqs).every((k) => reqs[k]) && score >= 80;

  const missing = Object.keys(reqs)
    .filter((k) => !reqs[k])
    .map((k) => MISSING_REMEDY[k] ?? k);

  return {
    vk,
    score,
    bars,
    reqs,
    mastered,
    missing,
    avgScore,
    counts: {
      guided: gN,
      guidedTotal: guided.length,
      inter: iN,
      interTotal: inter.length,
      blind: bN,
      blindTotal: blind.length,
      second: sN,
      secondTotal: second.length,
      total: labs.length,
      solved: solvedLabs.length,
    },
    hintHeavy,
    checkBest,
    reviewsDone: dueRet,
  };
}

/** A zeroed mastery snapshot for an unknown vulnerability key. */
export function emptyMastery(vk: string): MasterySnapshot {
  return {
    vk,
    score: 0,
    bars: { ...EMPTY_BARS },
    reqs: {},
    mastered: false,
    missing: [],
    avgScore: 0,
    counts: {
      guided: 0,
      guidedTotal: 0,
      inter: 0,
      interTotal: 0,
      blind: 0,
      blindTotal: 0,
      second: 0,
      secondTotal: 0,
      total: 0,
      solved: 0,
    },
    hintHeavy: false,
    checkBest: 0,
    reviewsDone: 0,
  };
}

/** Compute mastery for every vulnerability in the catalogue. */
export function computeAllMastery(ctx: EngineContext): MasterySnapshot[] {
  return ctx.catalog.vulnerabilities
    .map((v) => computeMastery(ctx, v.key))
    .filter((m): m is MasterySnapshot => m !== null);
}
