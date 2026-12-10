/**
 * Engine context + shared accessors.
 *
 * The original application kept its state in a single mutable global (`STATE`)
 * and its catalog in module-level constants. Here the same information arrives
 * as two explicit inputs, so every engine function is pure and unit-testable.
 */

import type { Catalog, Lab, LabNotes, LabProgress, MasteryBars, Progress, VulnerabilityProgress } from '../types/index.js';

export interface EngineContext {
  catalog: Catalog;
  progress: Progress;
}

export const EMPTY_NOTES: LabNotes = {
  hypothesis: '',
  observations: '',
  requests: '',
  payloads: '',
  endpoints: '',
  evidence: '',
};

export function blankLabProgress(): LabProgress {
  return {
    status: 'available',
    attempts: 0,
    hints: 0,
    time: 0,
    score: null,
    bestScore: null,
    startedAt: null,
    solvedAt: null,
    blindRevealed: false,
    reviewDone: false,
    notes: { ...EMPTY_NOTES },
    log: [],
    hintLog: [],
  };
}

export function blankVulnProgress(): VulnerabilityProgress {
  { return { conceptRead: false, checks: [], mastered: false, masteredAt: null, writeupIds: [] }; }
}

export function blankPreferences(): Progress['preferences'] {
  return {
    goals: [],
    hiddenGems: false,
    dailyGoalMinutes: 30,
    autoStartTimer: true,
    showHints: false,
    lastPlatform: null,
    seeded: false,
    blindRecent: [],
    blindLastTargetId: null,
  };
}

export function emptyProgress(): Progress {
  return {
    labs: {},
    vulnerabilities: {},
    attempts: [],
    reviews: [],
    writeups: [],
    history: [],
    preferences: blankPreferences(),
    heat: {},
    blind: { attempts: [], recent: [], lastTargetId: null },
    bookmarks: [],
    currentSession: null,
  };
}

/** Progress record for a lab (never null; returns a blank record when absent). */
export function labRec(ctx: EngineContext, id: string): LabProgress {
  const existing = ctx.progress.labs[id];
  if (!existing) return blankLabProgress();
  return {
    ...existing,
    notes: { ...EMPTY_NOTES, ...(existing.notes ?? {}) },
    log: existing.log ?? [],
    hintLog: existing.hintLog ?? [],
  };
}

/** Progress record for a lab, or null when the user has never touched it. */
export function peekLab(ctx: EngineContext, id: string): LabProgress | null {
  return ctx.progress.labs[id] ?? null;
}

/** Progress record for a vulnerability (never null). */
export function vulnRec(ctx: EngineContext, vk: string): VulnerabilityProgress {
  return (
    ctx.progress.vulnerabilities[vk] ?? {
      conceptRead: false,
      checks: [],
      mastered: false,
      masteredAt: null,
      writeupIds: [],
    }
  );
}

/** True when the user has solved the lab. */
export function isSolved(ctx: EngineContext, id: string): boolean {
  const r = ctx.progress.labs[id];
  return !!r && r.status === 'solved';
}

/** Catalog lookup by lab id. */
export function labById(ctx: EngineContext, id: string): Lab | undefined {
  return ctx.catalog.labs.find((l) => l.id === id);
}

/** Display name of a platform id. */
export function platName(ctx: EngineContext, id: string): string {
  return ctx.catalog.platformMeta[id]?.name ?? id;
}

/** Display colour of a platform id. */
export function platColor(ctx: EngineContext, id: string): string {
  return ctx.catalog.platformMeta[id]?.c ?? '#aebab2';
}

/** The vulnerability name for a lab. */
export function labVulnName(ctx: EngineContext, l: Lab): string {
  const v = ctx.catalog.vulnerabilities.find((x) => x.key === l.v);
  return v ? v.name : l.v;
}

/** The labs that count towards mastery for a vulnerability. */
export function labsFor(ctx: EngineContext, vk: string): Lab[] {
  return ctx.catalog.labs.filter(
    (l) => l.v === vk && l.resourceType !== 'ASSESSMENT' && l.resourceType !== 'HUNT',
  );
}

/** The individual (LAB-typed) labs for a vulnerability. */
export function individualFor(ctx: EngineContext, vk: string): Lab[] {
  return labsFor(ctx, vk).filter((l) => l.resourceType === 'LAB');
}

/** Hints for a lab: its own hints, else the vulnerability's hints. */
export function hintsFor(ctx: EngineContext, l: Lab): string[] {
  const own = (l as Lab & { hints?: string[] }).hints;
  if (own && own.length) return own;
  const list = ctx.catalog.hints[l.v];
  return list && list.length
    ? list
    : [
        'Investigate the attack surface methodically.',
        'Change one input at a time and observe.',
        'Compare normal vs abnormal behaviour.',
        'Consult the topic material, then try a targeted payload.',
      ];
}

/** Hints for a vulnerability key. */
export function hintList(ctx: EngineContext, vk: string): string[] {
  const list = ctx.catalog.hints[vk];
  return list && list.length
    ? list
    : [
        'Investigate the attack surface methodically.',
        'Change one input at a time and observe.',
        'Compare normal vs abnormal behaviour.',
        'Consult the topic material, then try a targeted payload.',
      ];
}

/** Exploitation method text for a vulnerability key. */
export function methodText(ctx: EngineContext, vk: string): string {
  return (
    ctx.catalog.methods[vk] ??
    'Work the attack surface methodically; confirm the vulnerability with a reliable indicator before escalating to impact.'
  );
}

/** The practice-mode tier of a lab, normalised for display. */
export function practiceTypeFor(l: Lab): string {
  const t = (l.type || 'intermediate').toLowerCase();
  return t === 'guided' ? 'GUIDED' : t === 'blind' ? 'BLIND' : t === 'second' ? 'SECOND' : t === 'ctf' ? 'CTF' : 'INTERMEDIATE';
}

/** Uppercase difficulty label. */
export function difficultyLabel(l: Lab): string {
  return String(l.difficulty ?? l.diff ?? 'unknown').toUpperCase();
}

/** Human-readable hint usage for a lab record. */
export function hintStr(r: { hints?: number } | null): string {
  return r?.hints ? r.hints + ' hint' + (r.hints > 1 ? 's' : '') + ' used' : 'no hints used';
}

/** Stable key for a weakness, used for de-duplication in the UI. */
export function weaknessKeyFor(vk: string, m: { bars: MasteryBars; hintHeavy: boolean }): string {
  const low = Object.entries(m.bars)
    .filter(([, v]) => v < 60)
    .sort((a, b) => a[1] - b[1])[0];
  return vk + '|' + (low ? low[0] : 'general') + (m.hintHeavy ? '|hintheavy' : '');
}
