/**
 * Progression engine.
 *
 * Faithful port of `progressionEngine` (source lines 3324-3340).
 *
 * LEARN → GUIDED → INTERMEDIATE → BLIND → 2ND PLATFORM → EXPLAIN → RETENTION.
 * Gated on evidence, never on the calendar.
 */

import type { ProgressionStage } from '../types/index.js';
import { type EngineContext, isSolved, labsFor, vulnRec } from './context.js';
import { computeMastery } from './mastery.js';

/** The current stage for one vulnerability. */
export function progressionStage(ctx: EngineContext, vk: string): ProgressionStage {
  const m = computeMastery(ctx, vk);
  const labs = labsFor(ctx, vk);
  const has = (t: string) => labs.some((l) => l.type === t);

  if (!vulnRec(ctx, vk).conceptRead) {
    return { id: 'LEARN', label: 'LEARN', hint: 'Read the attacker briefing' };
  }
  if (has('guided') && (m?.bars.guided ?? 0) < 100) {
    return { id: 'GUIDED', label: 'GUIDED LAB', hint: 'Solve the guided labs' };
  }
  if ((m?.bars.practical ?? 0) < 100) {
    return { id: 'INTERMEDIATE', label: 'PRACTICAL LAB', hint: 'Prove it on intermediate labs' };
  }
  if (has('blind') && (m?.bars.blind ?? 0) < 100) {
    return { id: 'BLIND', label: 'BLIND LAB', hint: 'Solve it with no label attached' };
  }
  if (has('second') && !labs.filter((l) => l.type === 'second').some((l) => isSolved(ctx, l.id))) {
    return { id: 'SECOND', label: '2ND PLATFORM', hint: 'Same bug, different stack' };
  }
  if (!m?.reqs.explanation) {
    return { id: 'EXPLAIN', label: 'EXPLAIN IT', hint: 'Pass the knowledge check' };
  }
  if (!m?.reqs.retention) {
    return { id: 'RETENTION', label: 'REVIEW', hint: 'Complete a spaced review' };
  }
  return { id: 'DONE', label: 'COMPLETE', hint: '' };
}

/** The stage for every vulnerability in the catalogue. */
export function progressionOrder(ctx: EngineContext): { key: string; stage: ProgressionStage }[] {
  return ctx.catalog.vulnerabilities.map((v) => ({ key: v.key, stage: progressionStage(ctx, v.key) }));
}
