/**
 * Weakness engine.
 *
 * Faithful port of `weaknessEngine` (source lines 3177-3257).
 *
 * The engine describes HOW the user is weak, not just the percentage: every
 * weakness carries an evidence-backed `why` and concrete `actions`.
 */

import type { Weakness } from '../types/index.js';
import { type EngineContext, isSolved, labsFor, peekLab } from './context.js';
import { computeMastery } from './mastery.js';

/** Weakness category labels. */
export const WEAK_CATEGORIES: Record<string, string> = {
  discovery: 'Discovery weakness',
  exploitation: 'Exploitation weakness',
  authorization: 'Authorization methodology weakness',
  input_id: 'Input identification weakness',
  api: 'API testing weakness',
  chaining: 'Chaining weakness',
  blind: 'Blind-solving weakness',
  explanation: 'Technical explanation weakness',
  impact: 'Impact / remediation weakness',
};

/**
 * Detect every weakness the current evidence supports.
 * Vulnerabilities with no attempts are not assessed — there is no evidence.
 */
export function detectWeaknesses(ctx: EngineContext): Weakness[] {
  const out: Weakness[] = [];

  for (const v of ctx.catalog.vulnerabilities) {
    const labs = labsFor(ctx, v.key);
    const attempted = labs.filter((l) => {
      const r = peekLab(ctx, l.id);
      return r && (r.attempts > 0 || r.status === 'solved' || r.status === 'failed');
    });
    if (!attempted.length) continue;

    const solvedLabs = labs.filter((l) => isSolved(ctx, l.id));
    const failed = labs.filter((l) => peekLab(ctx, l.id)?.status === 'failed').length;
    const blind = labs.filter((l) => l.type === 'blind');
    const blindSolved = blind.filter((l) => isSolved(ctx, l.id)).length;
    const blindTried = blind.filter((l) => {
      const r = peekLab(ctx, l.id);
      return r && (r.attempts > 0 || r.status === 'solved');
    }).length;

    const m = computeMastery(ctx, v.key);
    const scores = solvedLabs
      .map((l) => peekLab(ctx, l.id)?.score)
      .filter((n): n is number => typeof n === 'number');
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const hintSum = solvedLabs.reduce((s, l) => s + (peekLab(ctx, l.id)?.hints ?? 0), 0);
    const hintDep = Math.round((hintSum / Math.max(1, solvedLabs.length)) * 25);

    const reflect = ctx.progress.attempts.filter((a) => a.vk === v.key);
    const withImpact = reflect.filter((a) => a.reflect?.impact).length;
    const impactGap = reflect.length >= 2 && withImpact / reflect.length < 0.5;
    const discoveryGap =
      reflect.length >= 2 && reflect.filter((a) => a.reflect?.found).length / Math.max(1, reflect.length) < 0.6;

    const add = (
      id: string,
      why: string,
      actions: string[],
      severity: 'high' | 'medium' | 'low' = 'medium',
    ): void => {
      out.push({
        id,
        vk: v.key,
        cat: id,
        catLabel: WEAK_CATEGORIES[id] ?? id,
        vuln: v.name,
        why,
        actions,
        severity,
        stats: {
          solved: solvedLabs.length,
          attempted: attempted.length,
          failed,
          avgScore: avg,
          hintDep,
          blindSolved,
          blindTotal: blind.length,
          blindTried,
        },
      });
    };

    if (blind.length && blindSolved === 0 && (blindTried > 0 || (m?.bars.guided ?? 0) >= 100)) {
      add(
        'blind',
        `Understands ${v.name} when it is labelled, but cannot identify it on an unlabelled target. Blind success is 0 of ${blind.length}.`,
        [
          `Attempt a blind ${v.name} lab with hints hidden`,
          'Read the source/sink or authorization model before attacking',
        ],
        'high',
      );
    }

    if (hintDep >= 45 && solvedLabs.length >= 2) {
      add(
        'discovery',
        `Heavy hint dependency on ${v.name} - ${hintDep}% of a full hint set used per solve. Discovery, not syntax, is the bottleneck.`,
        [
          `Re-solve a previously hinted ${v.name} lab from a clean reset`,
          'Write your method before opening hint 1',
        ],
        'high',
      );
    }

    if (failed >= 2 && blindSolved === 0) {
      add(
        'exploitation',
        `Repeated failures on ${v.name} (${failed} marked failed). The theory is sound but the exploit path is not landing.`,
        [
          `Work a guided ${v.name} lab to rebuild the working technique`,
          `Re-read the exploitation concept for ${v.name}`,
        ],
        'high',
      );
    }

    if ((v.key === 'access' || v.key === 'api') && solvedLabs.length && blindSolved === 0) {
      add(
        'authorization',
        'Finds authorization bugs when the boundary is signposted, but cannot identify the authorization boundary unaided.',
        [
          'Map every object and action before testing authorization',
          `Re-run a solved ${v.name} lab in blind mode`,
        ],
        'high',
      );
    }

    if (v.key === 'sqli' || v.key === 'nosql' || v.key === 'cmdi' || v.key === 'ssti') {
      if (solvedLabs.length >= 2 && blindSolved === 0) {
        add(
          'input_id',
          `Strong at ${v.name} exploitation but weak at finding injection points - no blind solve yet.`,
          ['Practise parameter discovery: fuzz every input and diff the responses', `Work a blind ${v.name} lab`],
          'medium',
        );
      }
    }

    if (discoveryGap) {
      add(
        'discovery',
        'Post-solve reviews show you confirm exploitation more often than you identify the flaw (under 60% identification).',
        ['Slow the discovery phase down and record hypotheses before testing', 'Use the ATTACK NOTES panel as you go'],
        'medium',
      );
    }

    if (impactGap) {
      add(
        'impact',
        'Exploitation lands but impact and remediation are left thin in your post-solve reviews.',
        ['Write impact in terms of what an attacker can now do', 'Add the root cause and the fix to every writeup'],
        'medium',
      );
    }

    if (v.key === 'chain' || v.key === 'assess') {
      if (solvedLabs.length < 2) {
        add(
          'chaining',
          'Chaining is unproven - fewer than two multi-finding targets completed.',
          ['Run one blind attack chain end to end', 'Record each finding before chaining it'],
          'medium',
        );
      }
    }
  }

  const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
  out.sort((a, b) => order[a.severity]! - order[b.severity]! || b.stats.avgScore - a.stats.avgScore);
  return out;
}

/** Weaknesses that apply to one vulnerability. */
export function weaknessesForVuln(ctx: EngineContext, vk: string): Weakness[] {
  return detectWeaknesses(ctx).filter((w) => w.vk === vk);
}
