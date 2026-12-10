/**
 * Scoring engine.
 *
 * Faithful port of `scoringEngine` and `notesEvidenceScore` from the original
 * application (source lines 3023-3066). The score is evidence-weighted:
 * hints, time and post-solve reflection all move the number.
 */

import type { Lab, Reflection, ScoreResult, ScoreVerdict } from '../types/index.js';

export const SCORE_WEIGHTS = {
  time: 0.14,
  hints: 0.16,
  independence: 0.24,
  discovery: 0.18,
  technique: 0.14,
  evidence: 0.08,
  explanation: 0.06,
} as const;

/** Base independence score per practice-mode tier. */
export const INDEPENDENCE_BASE: Record<string, number> = {
  guided: 72,
  intermediate: 84,
  blind: 100,
  second: 88,
  ctf: 92,
  local: 86,
};

/** The record a score is computed from. */
export interface ScoreInput {
  time: number;
  hints: number;
  notes?: Partial<Record<'hypothesis' | 'observations' | 'requests' | 'payloads' | 'endpoints' | 'evidence', string>>;
}

/** Estimated seconds for a lab. */
export function estimateSeconds(l: Lab): number {
  return (l.estimatedMinutes ?? l.est ?? 30) * 60;
}

/**
 * Evidence rubric: how much of the 10-point evidence budget the notes earn.
 * Length thresholds are the original's — they are a proxy for "did you write
 * something down", not a quality judgement.
 */
export function notesEvidenceScore(rec: ScoreInput): number {
  const n = rec.notes ?? {};
  let pts = 0;
  if ((n.observations ?? '').trim().length > 40) pts += 2;
  if ((n.requests ?? '').trim().length > 20) pts += 2;
  if ((n.payloads ?? '').trim().length > 15) pts += 2;
  if ((n.evidence ?? '').trim().length > 30) pts += 3;
  if ((n.endpoints ?? '').trim().length > 10) pts += 1;
  return Math.min(100, Math.round((pts / 10) * 100));
}

/**
 * Compute the seven-part score for a lab attempt.
 *
 * `over` is time / estimate. Inside the estimate the time score is 100; beyond
 * it decays by 55 points per 100 % overrun, floored at 35.
 */
export function computeScore(l: Lab, rec: ScoreInput, reflect?: Reflection | null): ScoreResult {
  const est = estimateSeconds(l);
  const t = Math.max(rec.time || 0, 1);
  const over = est > 0 ? t / est : 1;
  const timeScore = over <= 1 ? 100 : Math.max(35, Math.round(100 - (over - 1) * 55));

  const hints = rec.hints || 0;
  const hintScore = Math.max(0, 100 - hints * 18);

  const blind = l.type === 'blind';
  const base = INDEPENDENCE_BASE[l.type] ?? 78;
  const independence = Math.max(10, Math.min(100, base - hints * (blind ? 22 : 15)));

  const rf = reflect ?? {};
  const depth = (rf.found && rf.rootcause ? 1 : 0) + (rf.surface ? 1 : 0) + (rf.method ? 1 : 0);
  const discovery = Math.round((depth / 3) * 100);
  const technique = rf.payload && rf.impact ? 100 : rf.payload ? 78 : 52;
  const evidence = notesEvidenceScore(rec);
  const whyText = String(rf.why == null ? '' : rf.why).trim();
  const explanation = whyText.length >= 40 ? 100 : whyText.length >= 15 ? 70 : 35;

  const total = Math.round(
    timeScore * SCORE_WEIGHTS.time +
      hintScore * SCORE_WEIGHTS.hints +
      independence * SCORE_WEIGHTS.independence +
      discovery * SCORE_WEIGHTS.discovery +
      technique * SCORE_WEIGHTS.technique +
      evidence * SCORE_WEIGHTS.evidence +
      explanation * SCORE_WEIGHTS.explanation,
  );

  return {
    total: Math.max(0, Math.min(100, total)),
    parts: { time: timeScore, hints: hintScore, independence, discovery, technique, evidence, explanation },
  };
}

/** Verdict band for a score. */
export function verdict(score: number): ScoreVerdict {
  if (score >= 90) return { label: 'EXCEPTIONAL', color: 'var(--sig)' };
  if (score >= 78) return { label: 'STRONG', color: 'var(--sig)' };
  if (score >= 60) return { label: 'ACCEPTABLE', color: 'var(--amb)' };
  return { label: 'NEEDS WORK', color: 'var(--red)' };
}
