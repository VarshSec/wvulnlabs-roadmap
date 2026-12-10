/**
 * Dashboard statistics.
 *
 * Faithful port of `todayStats()` (source lines 3850-3865) and `dbCounts()`
 * (source lines 3977-3989), extended with the values the File A status strip
 * and command bar need.
 *
 * **Every number here is derived from real records.** Nothing is hard-coded.
 */

import type { DashboardStats } from '../types/index.js';
import { type EngineContext, isSolved, peekLab } from './context.js';
import { addDays, todayStr } from './date.js';
import { computeAllMastery } from './mastery.js';
import { dueReviews } from './review.js';

/** Catalogue-wide counts (identical for every user). */
export interface CatalogCounts {
  /** Total records in the catalogue. */
  total: number;
  /** Records that are individually-attemptable labs. */
  labs: number;
  /** Records that are not individual labs (pools, projects, boxes, …). */
  misc: number;
  /** Labs whose type is `blind`. */
  blind: number;
  /** Labs that run on the user's own machine. */
  local: number;
  /** Distinct platforms referenced by at least one record. */
  platforms: number;
  /** Records carrying a verification block that says `verified`. */
  verified: number;
  /** Counts per non-LAB resource type. */
  byType: Record<string, number>;
  /** Records carrying an explicit source URL. */
  withSource: number;
}

/** Count the catalogue the way the original application did. */
export function catalogCounts(ctx: EngineContext): CatalogCounts {
  let labs = 0;
  let misc = 0;
  let blind = 0;
  let local = 0;
  let verified = 0;
  let withSource = 0;
  const plats: Record<string, boolean> = {};
  const byType: Record<string, number> = {};

  for (const l of ctx.catalog.labs) {
    const rt = l.resourceType || 'LAB';
    if (rt === 'LAB') {
      labs++;
      if (l.verification?.status === 'verified') verified++;
    } else {
      misc++;
    }
    byType[rt] = (byType[rt] ?? 0) + 1;
    if (l.type === 'blind') blind++;
    if (l.environment === 'local' || l.local) local++;
    // "Carries an explicit source" means the record states where it came from —
    // a verifiedSource, a sourceUrl, or a verification block naming a source.
    // A bare URL is not attribution.
    if (l.verifiedSource || l.sourceUrl || l.verification?.source) withSource++;
    plats[l.plat] = true;
  }

  return {
    total: ctx.catalog.labs.length,
    labs,
    misc,
    blind,
    local,
    platforms: Object.keys(plats).length,
    verified,
    byType,
    withSource,
  };
}

/**
 * The user's dashboard statistics.
 * A brand-new user gets zeros everywhere — never placeholder numbers.
 */
export function dashboardStats(ctx: EngineContext, now: Date = new Date()): DashboardStats {
  let solved = 0;
  let blindSolved = 0;
  let noHintSolved = 0;
  let failed = 0;
  let inProgress = 0;
  let sum = 0;
  let n = 0;

  for (const id of Object.keys(ctx.progress.labs)) {
    const r = ctx.progress.labs[id]!;
    if (r.status === 'failed') failed++;
    if (r.status === 'in_progress') inProgress++;
    if (r.status !== 'solved') continue;
    const l = ctx.catalog.labs.find((x) => x.id === id);
    solved++;
    if (l && l.type === 'blind') blindSolved++;
    if (!r.hints) noHintSolved++;
    if (typeof r.score === 'number') {
      sum += r.score;
      n++;
    }
  }

  const mastery = computeAllMastery(ctx);
  const mastered = mastery.filter((m) => m.mastered).length;
  const totalMasterable = mastery.length;

  // Streak: consecutive days with practice, counting back from today.
  const heat = ctx.progress.heat ?? {};
  const streakDays = computeStreak(heat, now);

  // Platforms practised in the last 7 days, derived from the heatmap dates.
  const weekStart = addDays(todayStr(now), -6);
  const weekDates = new Set(Object.keys(heat).filter((d) => d >= weekStart && d <= todayStr(now)));
  const platformsThisWeek = new Set<string>();
  for (const id of Object.keys(ctx.progress.labs)) {
    const r = ctx.progress.labs[id]!;
    if (r.solvedAt === null) continue;
    const day = isoDay(r.solvedAt);
    if (weekDates.has(day)) {
      const l = ctx.catalog.labs.find((x) => x.id === id);
      if (l) platformsThisWeek.add(l.plat);
    }
  }

  const weekMinutes = Math.round(
    Object.entries(heat)
      .filter(([d]) => d >= weekStart && d <= todayStr(now))
      .reduce((acc, [, v]) => acc + (v || 0), 0),
  );

  return {
    totalLabs: catalogCounts(ctx).total,
    totalPractices: ctx.progress.attempts.length,
    solved,
    failed,
    inProgress,
    blindSolved,
    noHintSolved,
    avgScore: n ? Math.round(sum / n) : 0,
    mastered,
    masteryPercent: totalMasterable ? Math.round((mastered / totalMasterable) * 100) : 0,
    totalMasterable,
    streakDays,
    platformsThisWeek: platformsThisWeek.size,
    activeSession: ctx.progress.currentSession,
    dueReviews: dueReviews(ctx, now).length,
    weekMinutes,
    lastSyncAt: null,
  };
}

/** Consecutive days with practice, counting back from today. */
export function computeStreak(heat: Record<string, number>, now: Date = new Date()): number {
  let streak = 0;
  let day = todayStr(now);
  for (let i = 0; i < 400; i++) {
    const minutes = heat[day] ?? 0;
    if (minutes <= 0) {
      // A streak may still be alive if today has no practice yet but yesterday did.
      if (i === 0) {
        day = addDays(day, -1);
        continue;
      }
      break;
    }
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/** `YYYY-MM-DD` for an epoch-millisecond timestamp (local time). */
export function isoDay(ts: number): string {
  return todayStr(new Date(ts));
}

/** True when the user has solved the given lab. */
export function solvedFlag(ctx: EngineContext, id: string): boolean {
  return isSolved(ctx, id);
}

/** Progress record for a lab, or null. */
export function labProgress(ctx: EngineContext, id: string) {
  return peekLab(ctx, id);
}
