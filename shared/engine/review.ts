/**
 * Review engine (spaced repetition at +3 / +7 / +14 / +30 days).
 *
 * Faithful port of `reviewEngine` (source lines 3262-3317).
 */

import type { Review, ReviewType } from '../types/index.js';
import { type EngineContext, isSolved, labsFor } from './context.js';
import { addDays, todayStr } from './date.js';

export const REVIEW_STEPS = [3, 7, 14, 30] as const;

/** The five review types. */
export const REVIEW_TYPES: { id: ReviewType; label: string; desc: string }[] = [
  {
    id: 'knowledge_check',
    label: 'Knowledge check',
    desc: 'Targeted questions on the vulnerability you practised.',
  },
  { id: 'blind_lab', label: 'Blind lab', desc: 'Re-attack a blind lab on this vulnerability.' },
  {
    id: 'mini_challenge',
    label: 'Mini challenge',
    desc: 'A single objective, no guidance.',
  },
  {
    id: 'attack_decision',
    label: 'Attack decision',
    desc: 'Decide what you would test next, and why.',
  },
  {
    id: 'vuln_identification',
    label: 'Identify the vulnerability',
    desc: 'Given behaviour only, name the class and prove it.',
  },
];

/** Deterministic review id — the original used `rv_<vk>_<due>`. */
export function reviewId(vk: string, due: string): string {
  return 'rv_' + vk + '_' + due;
}

/**
 * Build the review schedule for a vulnerability.
 *
 * Returns the reviews that do not exist yet. The caller decides whether to
 * persist them — the engine itself never mutates state.
 */
export function scheduleReviews(
  ctx: EngineContext,
  vk: string,
  now: Date = new Date(),
): Review[] {
  const t = todayStr(now);
  const made: Review[] = [];

  for (const [i, d] of REVIEW_STEPS.entries()) {
    const due = addDays(t, d);
    const exists = ctx.progress.reviews.some((r) => r.vk === vk && r.due === due);
    if (exists) continue;

    const labs = labsFor(ctx, vk);
    const blind = labs.filter((l) => l.type === 'blind' && !isSolved(ctx, l.id));
    const anyLab = labs.find((l) => !isSolved(ctx, l.id)) ?? labs[0] ?? null;

    const type: ReviewType =
      i === 0
        ? 'knowledge_check'
        : blind.length
          ? 'blind_lab'
          : i === 1
            ? 'mini_challenge'
            : i === 2
              ? 'attack_decision'
              : 'vuln_identification';

    made.push({
      id: reviewId(vk, due),
      vk,
      due,
      type,
      labId: type === 'blind_lab' || type === 'mini_challenge' ? (blind[0]?.id ?? anyLab?.id ?? null) : null,
      status: 'scheduled',
      createdAt: now.getTime(),
      completedAt: null,
    });
  }

  return made;
}

/** Reviews that are due today or overdue, oldest first. */
export function dueReviews(ctx: EngineContext, now: Date = new Date()): Review[] {
  const t = todayStr(now);
  return ctx.progress.reviews
    .filter((r) => r.status === 'scheduled' && r.due <= t)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/** Reviews scheduled within the next `days` days. */
export function upcomingReviews(ctx: EngineContext, days = 14, now: Date = new Date()): Review[] {
  const t = todayStr(now);
  const lim = addDays(t, days);
  return ctx.progress.reviews
    .filter((r) => r.status === 'scheduled' && r.due <= lim)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/** Reviews belonging to one vulnerability. */
export function reviewsFor(ctx: EngineContext, vk: string): Review[] {
  return ctx.progress.reviews.filter((r) => r.vk === vk);
}

/** The review type descriptor for a type id. */
export function reviewTypeMeta(id: string): { id: ReviewType; label: string; desc: string } {
  return REVIEW_TYPES.find((t) => t.id === id) ?? REVIEW_TYPES[0]!;
}
