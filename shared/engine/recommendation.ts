/**
 * Recommendation engine — "what should I attack right now".
 *
 * Faithful port of `recommendationEngine` (source lines 3346-3560).
 *
 * The engine is a pure function of (catalog, progress). Every branch returns a
 * human-readable `reason` computed from the same inputs that produced the
 * ranking, so the UI never has to invent an explanation.
 */

import type { AttackChain, Lab, LabProgress, Recommendation } from '../types/index.js';
import {
  type EngineContext,
  blankLabProgress,
  hintStr,
  isSolved,
  labsFor,
  peekLab,
  platName,
  practiceTypeFor,
  weaknessKeyFor,
} from './context.js';
import { ucfirst } from './date.js';
import { computeMastery } from './mastery.js';
import { progressionStage } from './progression.js';
import { dueReviews, reviewTypeMeta } from './review.js';
import { detectWeaknesses } from './weakness.js';

/** Ranking preference per practice-mode tier — lower sorts earlier. */
export const TYPE_ORDER: Record<string, number> = {
  guided: 0,
  intermediate: 1,
  blind: 2,
  second: 3,
  ctf: 4,
  local: 5,
};

/** A ranked candidate lab with its reasons. */
export interface RankedLab {
  lab: Lab;
  score: number;
  reasons: string[];
  recommendedDifficulty: string;
  practiceType: string;
}

/** Optional hooks the caller can inject (kept out of the engine's inputs). */
export interface RecommendationHooks {
  /** The hunting-methodology recommendation, if the caller wants it in the cascade. */
  huntRecommendation?: () => Recommendation | null;
  /** The next attack chain to attempt. */
  nextChain?: () => AttackChain | null;
}

/**
 * Rank the unsolved labs of one vulnerability.
 */
export function rankFor(ctx: EngineContext, vk: string): RankedLab[] {
  const st = progressionStage(ctx, vk);
  const labs = labsFor(ctx, vk);
  const solvedHere = labs.filter((l) => isSolved(ctx, l.id));
  const plats = new Set(solvedHere.map((l) => l.plat));
  const techs = new Set(solvedHere.map((l) => l.technology ?? l.tech ?? 'Web'));
  const lastPlat = ctx.progress.preferences.lastPlatform;
  const now = Date.now();

  return labs
    .filter((l) => !isSolved(ctx, l.id))
    .map((l) => {
      const r: LabProgress = peekLab(ctx, l.id) ?? blankLabProgress();
      let score = 0;
      const reasons: string[] = [];

      const order = TYPE_ORDER[l.type] !== undefined ? TYPE_ORDER[l.type]! : 5;
      score += (5 - order) * 14;

      if (st.id === 'BLIND' && l.type === 'blind') {
        score += 55;
        reasons.push('blind lab matches your current stage');
      }
      if (st.id === 'GUIDED' && l.type === 'guided') {
        score += 45;
        reasons.push('guided lab: you have not cleared the guided tier');
      }
      if (st.id === 'INTERMEDIATE' && l.type === 'intermediate') {
        score += 42;
        reasons.push('intermediate lab matches your current stage');
      }
      if (st.id === 'SECOND' && l.type === 'second') {
        score += 38;
        reasons.push('second platform: same bug, different stack');
      }

      if (!plats.has(l.plat)) {
        score += 18;
        reasons.push('new platform (' + platName(ctx, l.plat) + ')');
      }
      if (!techs.has(l.technology ?? l.tech ?? 'Web')) {
        score += 12;
        reasons.push('new technology (' + (l.technology ?? l.tech ?? 'Web') + ')');
      }
      if (lastPlat && l.plat !== lastPlat) score += 8;

      if (r.hints > 0) {
        score -= r.hints * 8;
        reasons.push('retry - you used ' + r.hints + ' hint' + (r.hints > 1 ? 's' : '') + ' last time');
      }
      if (r.status === 'failed') {
        score += 9;
        reasons.push('previous attempt failed');
      }
      if (r.attempts > 1) score += 5;

      if (ctx.progress.preferences.hiddenGems) {
        if (l.tier === 'obscure') {
          score += 20;
          reasons.push('hidden gem platform');
        } else if (l.tier === 'opensource') score += 9;
        else score -= 8;
      } else if (l.tier === 'mainstream') score += 5;

      const ageDays = r.startedAt ? Math.floor((now - r.startedAt) / 86400000) : 99;
      if (ageDays > 21 && l.type !== 'blind') score += 7;

      score += (l.quality ?? 80) / 30;
      if (l.est) score -= l.est / 60;

      const goals = ctx.progress.preferences.goals ?? [];
      if (goals.indexOf(l.v) >= 0 && goals.length <= 3) {
        score += 16;
        reasons.push('matches your focus goal');
      }

      const difficultyFit = fitDifficulty(ctx, l);
      score += difficultyFit.bonus;
      if (difficultyFit.reason) reasons.push(difficultyFit.reason);

      return {
        lab: l,
        score,
        reasons,
        recommendedDifficulty: difficultyFit.label,
        practiceType: practiceTypeFor(l),
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** Does the lab difficulty match the user's current stage? */
export function fitDifficulty(
  ctx: EngineContext,
  l: Lab,
): { bonus: number; label: string; reason: string | null } {
  const stage = progressionStage(ctx, l.v).id;
  const want =
    stage === 'GUIDED' ? 'intro' : stage === 'INTERMEDIATE' ? 'intermediate' : stage === 'BLIND' ? 'practitioner' : 'expert';
  const map: Record<string, string[]> = {
    intro: ['intro', 'easy'],
    easy: ['easy'],
    intermediate: ['intermediate', 'medium'],
    practitioner: ['practitioner', 'medium', 'hard'],
    expert: ['expert', 'hard'],
  };
  const ok = map[want] ?? [];
  if (ok.indexOf(String(l.difficulty ?? l.diff)) >= 0) {
    return { bonus: 14, label: want, reason: 'difficulty matches your ' + want + ' stage' };
  }
  if (want === 'intro' && (l.difficulty ?? l.diff) === 'intermediate') {
    return { bonus: -6, label: 'intermediate', reason: null };
  }
  return { bonus: 0, label: l.difficulty ?? l.diff ?? 'unknown', reason: null };
}

/** The best candidate lab for one vulnerability. */
export function nextForVuln(ctx: EngineContext, vk: string): RankedLab | null {
  return rankFor(ctx, vk)[0] ?? null;
}

/**
 * Build the personal practice queue.
 *
 * Ranks the unsolved labs across every vulnerability, keeping the highest
 * scoring candidate per vulnerability so the queue is diverse rather than a
 * list of the same class repeated.
 */
export function buildQueue(ctx: EngineContext, limit = 20): RankedLab[] {
  const best: RankedLab[] = [];
  for (const v of ctx.catalog.vulnerabilities) {
    const top = rankFor(ctx, v.key)[0];
    if (top) best.push(top);
  }
  return best.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * The single top-level decision: what to attack right now.
 *
 * Priority cascade (faithful to the original):
 *  0. resume an unfinished session (wins only if it is not stale)
 *  1. due reviews (scheduled obligations outrank everything)
 *  2. weakness-driven practice
 *  3. explicit focus goals
 *  3.5 hunting methodology gap (injected hook)
 *  4. weakest vulnerability by score, with real labs remaining
 *  5. attack chains / assessments
 */
export function getNextPractice(ctx: EngineContext, hooks: RecommendationHooks = {}): Recommendation {
  // 0. resume an open session
  let resumed: (Recommendation & { lab: Lab }) | null = null;
  for (const id of Object.keys(ctx.progress.labs)) {
    const r = ctx.progress.labs[id]!;
    if (r.status === 'in_progress') {
      const l = ctx.catalog.labs.find((x) => x.id === id);
      if (l) {
        resumed = {
          lab: l,
          reason: 'You have an unfinished session (' + hintStr(r) + ')',
          priority: 'HIGH',
          weakness: 'incomplete_attempt',
          recommendedDifficulty: String(l.difficulty ?? l.diff ?? 'unknown').toUpperCase(),
          practiceType: practiceTypeFor(l),
        };
        break;
      }
    }
  }

  // 1. due reviews first — they are scheduled obligations
  const due = dueReviews(ctx);
  if (due.length) {
    const r = due[0]!;
    const l = r.labId ? ctx.catalog.labs.find((x) => x.id === r.labId) : undefined;
    const meta = reviewTypeMeta(r.type);
    const name = ctx.catalog.vulnerabilities.find((v) => v.key === r.vk)?.name ?? r.vk;
    return {
      lab: l ?? null,
      review: r,
      reason: `Spaced review due for ${name} (${meta.label.toLowerCase()})`,
      priority: 'HIGH',
      weakness: 'retention_' + r.type,
      recommendedDifficulty: l ? String(l.difficulty ?? l.diff ?? 'unknown').toUpperCase() : 'practitioner',
      practiceType: r.type,
    };
  }

  // 2. weakness-driven practice
  const weak = detectWeaknesses(ctx).filter((w) => w.severity === 'high' && w.vk);
  for (const w of weak) {
    const pick = nextForVuln(ctx, w.vk);
    if (pick && pick.lab.type === 'blind') {
      return {
        lab: pick.lab,
        reason: w.why,
        priority: 'HIGH',
        weakness: w.cat,
        recommendedDifficulty: pick.recommendedDifficulty,
        practiceType: pick.practiceType,
      };
    }
  }

  // 3. explicit focus goals
  const goals = ctx.progress.preferences.goals ?? [];
  for (const vk of goals) {
    const pick = nextForVuln(ctx, vk);
    if (pick) {
      const name = ctx.catalog.vulnerabilities.find((v) => v.key === vk)?.name ?? vk;
      return {
        lab: pick.lab,
        reason: `Focus goal: ${name}. ${pick.reasons.slice(0, 2).join('; ')}.`,
        priority: 'NORMAL',
        weakness: 'goal_focus',
        recommendedDifficulty: pick.recommendedDifficulty,
        practiceType: pick.practiceType,
      };
    }
  }

  // 3.5 hunting methodology gap
  if (hooks.huntRecommendation) {
    try {
      const hr = hooks.huntRecommendation();
      if (hr) return hr;
    } catch {
      /* the hook must never break the recommendation */
    }
  }

  // 4. weakest vulnerability by score, with real labs remaining
  let best: { v: (typeof ctx.catalog.vulnerabilities)[number]; pick: RankedLab; combined: number; m: ReturnType<typeof computeMastery> } | null = null;
  for (const v of ctx.catalog.vulnerabilities) {
    const m = computeMastery(ctx, v.key);
    if (!m || m.mastered) continue;
    const pick = nextForVuln(ctx, v.key);
    if (!pick) continue;
    const combined = pick.score + (100 - m.score) * 0.55;
    if (!best || combined > best.combined) best = { v, pick, combined, m };
  }

  if (resumed && best) {
    const r = peekLab(ctx, resumed.lab.id);
    const age = r?.startedAt ? (Date.now() - r.startedAt) / 86400000 : 99;
    if (age < 3) return resumed;
  }
  if (resumed) return resumed;

  if (best) {
    const p = best.pick;
    const why = p.reasons.length ? p.reasons.slice(0, 3).join('; ') : 'next unsolved lab for this vulnerability';
    return {
      lab: p.lab,
      reason: `Weakest area right now (${best.v.name} at ${best.m!.score}%). ${ucfirst(why)}.`,
      priority: best.m!.score < 45 ? 'HIGH' : 'NORMAL',
      weakness: weaknessKeyFor(best.v.key, best.m!),
      recommendedDifficulty: p.recommendedDifficulty,
      practiceType: p.practiceType,
    };
  }

  // 5. graduated: attack chains / assessments
  if (hooks.nextChain) {
    const chainRec = hooks.nextChain();
    if (chainRec) {
      return {
        lab: null,
        chain: chainRec,
        reason: 'All individual labs solved in your weakest area - move to chaining (' + chainRec.title + ')',
        priority: 'NORMAL',
        weakness: 'chaining',
        recommendedDifficulty: chainRec.difficulty,
        practiceType: 'CHAIN',
      };
    }
  }

  return {
    lab: null,
    reason: 'Every lab in the database is solved. Run a blind assessment or an attack chain.',
    priority: 'NORMAL',
    weakness: 'none',
    recommendedDifficulty: 'expert',
    practiceType: 'ASSESSMENT',
  };
}
