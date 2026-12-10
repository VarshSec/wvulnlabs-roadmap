/**
 * Blind practice engine.
 *
 * Faithful port of `blindEngine` (source lines 6768-6826).
 *
 * Blind mode hides the vulnerability label. Only labs that carry a *verified*
 * individual challenge can be used, otherwise the "blind" target would be
 * unanswerable or the hint would leak.
 */

import type { Lab } from '../types/index.js';
import { type EngineContext, peekLab } from './context.js';
import { computeMastery } from './mastery.js';
import { detectWeaknesses } from './weakness.js';

/**
 * A lab is blind-eligible when it is an individual lab with a verified URL,
 * a title and a verification record that says so.
 */
export function blindEligible(l: Lab | undefined): boolean {
  if (!l || l.resourceType !== 'LAB') return false;
  if (l.individualChallenge !== true) return false;
  if (!l.url || l.url.indexOf('http') !== 0) return false;
  if (!l.v) return false;
  const v = l.verification;
  if (!v) return false;
  if (String(v.status ?? '').toLowerCase() !== 'verified') return false;
  if (v.urlVerified !== true || v.titleVerified !== true || v.individualChallengeVerified !== true) return false;
  return true;
}

/** A scored blind candidate. */
export interface BlindCandidate {
  lab: Lab;
  score: number;
  why: string[];
}

/** Every blind-eligible lab. */
export function blindPool(ctx: EngineContext): Lab[] {
  return ctx.catalog.labs.filter((l) => blindEligible(l));
}

/** Per-family blind identification accuracy. */
export function familyAccuracy(ctx: EngineContext): Record<string, { n: number; id: number }> {
  const m: Record<string, { n: number; id: number }> = {};
  for (const a of ctx.progress.blind?.attempts ?? []) {
    const f = a.family ?? '?';
    if (!m[f]) m[f] = { n: 0, id: 0 };
    m[f].n++;
    if (a.identified) m[f].id++;
  }
  return m;
}

/**
 * Score every blind-eligible lab.
 *
 * The original used a random pick from the top five to keep the experience
 * varied. That randomness is deliberately **not** reproduced here: the engine
 * returns a deterministic, ranked list and the caller decides how to vary.
 */
export function blindCandidates(ctx: EngineContext): BlindCandidate[] {
  const pool = blindPool(ctx);
  const solvedBlind: Record<string, boolean> = {};
  for (const a of ctx.progress.blind?.attempts ?? []) {
    if (a.solved) solvedBlind[a.labId] = true;
  }
  const last = ctx.progress.blind?.lastTargetId;
  const recent = ctx.progress.blind?.recent ?? [];

  const weakVks: Record<string, boolean> = {};
  for (const w of detectWeaknesses(ctx)) {
    if (w.vk && w.severity === 'high') weakVks[w.vk] = true;
  }
  const acc = familyAccuracy(ctx);

  return pool
    .map((l) => {
      const r = peekLab(ctx, l.id) ?? { status: 'available' as const };
      let s = 50;
      const why: string[] = [];
      const fam = ctx.catalog.vulnCategory[l.v] ?? '?';

      if (solvedBlind[l.id]) s -= 40;
      else s += 10;

      if (weakVks[l.v]) {
        s += 30;
        why.push('weak area');
      }
      const m = computeMastery(ctx, l.v);
      if (m && m.score < 50) {
        s += 14;
        why.push('low mastery');
      }
      if (acc[fam] && acc[fam].n >= 2 && acc[fam].id / acc[fam].n < 0.5) {
        s += 26;
        why.push('weak identification in this family');
      }
      if (l.id === last) s -= 35;
      if (recent.indexOf(l.v) >= 0) s -= 14;
      else {
        s += 8;
        why.push('family not recently practised');
      }
      if (recent.indexOf(l.plat) >= 0) s -= 6;
      else s += 5;
      if (r.status === 'failed') {
        s += 12;
        why.push('retry after failure');
      }
      // prefer targets whose URL does not itself reveal the class
      if (l.environment === 'local' || /github\.com|owasp\.org|itsecgames|appspot|overthewire|\/$/.test(l.url)) {
        s += 12;
      }
      s += (l.quality ?? 80) / 25;

      return { lab: l, score: s, why };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Blind engine statistics. */
export function blindStats(ctx: EngineContext): {
  eligible: number;
  native: number;
  families: number;
  vulns: number;
  attempts: number;
  solved: number;
  idRate: number;
} {
  const pool = blindPool(ctx);
  const fams: Record<string, boolean> = {};
  const vulns: Record<string, boolean> = {};
  for (const l of pool) {
    fams[ctx.catalog.vulnCategory[l.v] ?? '?'] = true;
    vulns[l.v] = true;
  }
  const native = ctx.catalog.labs.filter((l) => l.type === 'blind').length;
  const attempts = ctx.progress.blind?.attempts ?? [];
  const solved = attempts.filter((a) => a.solved).length;
  const idRate = attempts.length ? Math.round((attempts.filter((a) => a.identified).length / attempts.length) * 100) : 0;
  return {
    eligible: pool.length,
    native,
    families: Object.keys(fams).length,
    vulns: Object.keys(vulns).length,
    attempts: attempts.length,
    solved,
    idRate,
  };
}
