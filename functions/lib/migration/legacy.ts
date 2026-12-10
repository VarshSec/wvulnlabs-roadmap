/**
 * Legacy state conversion.
 *
 * A faithful port of the original application's `migrateState()` and
 * `fromLegacy()` (source lines 2873-2938 of the SOLO WEB VULN OS file),
 * extended with the mapping to relational rows and the import report.
 *
 * The repair rules are preserved exactly:
 *   - `labs[id].note` (string) becomes `labs[id].notes.observations`
 *   - missing `notes` / `hintLog` / `log` arrays are created
 *   - non-array `attempts` / `reviews` / `history` become arrays
 *   - non-object `labs` / `vulnerabilities` / `mastery` / `weaknesses` /
 *     `writeups` become objects
 *   - `attempts[].practiceMode` is back-filled from `blind` / `practiceType`
 */

import type { LabNotes } from '../../../shared/types/index.js';

/** The current state version. */
export const STATE_VERSION = 7;

/** The storage keys the original application used. */
export const STORE_KEY = 'wvlabos_state_v1';
export const LEGACY_KEY = 'cmc_labos_v1';

/** The shape of the payload. */
export type LegacyShape = 'wvlabos_state_v1' | 'cmc_labos_v1' | 'unknown';

/** A legacy state object, loosely typed. */
export type LegacyState = Record<string, unknown>;

/** The six structured note fields, with their defaults. */
export function blankNotes(): LabNotes {
  return { hypothesis: '', observations: '', requests: '', payloads: '', endpoints: '', evidence: '' };
}

/** A blank v7 state. */
export function defaultState(): LegacyState {
  return {
    version: STATE_VERSION,
    createdAt: Date.now(),
    labs: {},
    vulnerabilities: {},
    mastery: {},
    attempts: [],
    reviews: [],
    weaknesses: [],
    writeups: [],
    history: [],
    preferences: {
      goals: [],
      hiddenGems: false,
      dailyGoalMinutes: 30,
      autoStartTimer: true,
      showHints: false,
      lastPlatform: null,
      seeded: false,
    },
    currentSession: null,
    heat: {},
    blind: { attempts: [], recent: [], lastTargetId: null },
    workbench: { bookmarks: [], tabs: [], lastUrl: null, lastResourceId: null, activeTabId: null },
    cli: { history: [], open: false },
  };
}

/**
 * Detect which legacy shape a payload uses.
 */
export function detectShape(payload: unknown): LegacyShape {
  if (!payload || typeof payload !== 'object') return 'unknown';
  const p = payload as Record<string, unknown>;
  if (p.vuln && typeof p.vuln === 'object') return 'cmc_labos_v1';
  if (p.labs && typeof p.labs === 'object') return 'wvlabos_state_v1';
  if (p.vulnerabilities && typeof p.vulnerabilities === 'object') return 'wvlabos_state_v1';
  return 'unknown';
}

/**
 * Repair a v7 payload in place — a faithful port of `migrateState()`.
 */
export function migrateState(raw: unknown): LegacyState {
  const fresh = defaultState();
  if (!raw || typeof raw !== 'object') return fresh;

  const source = raw as Record<string, unknown>;
  const out: LegacyState = Object.assign(fresh, source);

  out['preferences'] = Object.assign(
    fresh['preferences'] as object,
    (source['preferences'] as object) ?? {},
  );
  out['heat'] = source['heat'] ?? {};

  // Faithful to the original: an array is still an object, so `writeups`
  // (an array) is preserved. Only a non-object is replaced.
  for (const k of ['labs', 'vulnerabilities', 'mastery', 'weaknesses', 'writeups']) {
    const v = out[k];
    if (!v || typeof v !== 'object') out[k] = {};
  }
  for (const k of ['attempts', 'reviews', 'history']) {
    if (!Array.isArray(out[k])) out[k] = [];
  }

  const blind = out['blind'];
  if (!blind || typeof blind !== 'object') out['blind'] = { attempts: [], recent: [], lastTargetId: null };
  const blindObj = out['blind'] as Record<string, unknown>;
  if (!Array.isArray(blindObj['attempts'])) blindObj['attempts'] = [];
  if (!Array.isArray(blindObj['recent'])) blindObj['recent'] = [];

  const wb = out['workbench'];
  if (!wb || typeof wb !== 'object') out['workbench'] = { bookmarks: [], tabs: [] };
  const wbObj = out['workbench'] as Record<string, unknown>;
  if (!Array.isArray(wbObj['bookmarks'])) wbObj['bookmarks'] = [];
  if (!Array.isArray(wbObj['tabs'])) wbObj['tabs'] = [];

  const cli = out['cli'];
  if (!cli || typeof cli !== 'object') out['cli'] = { history: [], open: false };
  const cliObj = out['cli'] as Record<string, unknown>;
  if (!Array.isArray(cliObj['history'])) cliObj['history'] = [];

  // Back-fill the practice mode on older attempts.
  for (const a of out['attempts'] as Record<string, unknown>[]) {
    if (!a) continue;
    if (a['practiceMode'] === undefined || a['practiceMode'] === null) {
      const practiceType = String(a['practiceType'] ?? '');
      a['practiceMode'] = a['blind']
        ? 'blind'
        : practiceType === 'GUIDED'
          ? 'guided'
          : practiceType === 'BLIND'
            ? 'blind'
            : 'intermediate';
    }
  }

  // Legacy shape: labs[id].note -> labs[id].notes.observations
  const labs = out['labs'] as Record<string, unknown>;
  for (const id of Object.keys(labs)) {
    const r = labs[id] as Record<string, unknown> | undefined;
    if (!r || typeof r !== 'object') continue;
    if (typeof r['note'] === 'string') {
      const notes = (r['notes'] as Partial<LabNotes>) ?? blankNotes();
      if (!notes.observations) notes.observations = r['note'];
      r['notes'] = notes;
      delete r['note'];
    }
    if (!r['notes']) r['notes'] = blankNotes();
    if (!Array.isArray(r['hintLog'])) r['hintLog'] = [];
    if (!Array.isArray(r['log'])) r['log'] = [];
  }

  out['version'] = STATE_VERSION;
  return out;
}

/**
 * Convert a `cmc_labos_v1` payload into the v7 shape — a faithful port of
 * `fromLegacy()`.
 */
export function fromLegacy(legacy: Record<string, unknown>): LegacyState {
  const s = defaultState();
  const prefs = s['preferences'] as Record<string, unknown>;

  prefs['hiddenGems'] = !!legacy['hiddenGems'];
  prefs['lastPlatform'] = (legacy['lastPlatform'] as string | null) ?? null;
  s['heat'] = legacy['heat'] ?? {};

  const labs = (legacy['labs'] ?? {}) as Record<string, Record<string, unknown>>;
  for (const id of Object.keys(labs)) {
    const o = labs[id];
    if (!o) continue;
    const rec: Record<string, unknown> = {
      status: o['status'] ?? 'available',
      attempts: o['attempts'] ?? 0,
      hints: o['hints'] ?? 0,
      time: o['time'] ?? 0,
      score: typeof o['score'] === 'number' ? o['score'] : null,
      bestScore: typeof o['score'] === 'number' ? o['score'] : null,
      startedAt: o['startedAt'] ?? null,
      solvedAt: o['solvedAt'] ?? null,
      blindRevealed: !!o['blindRevealed'],
      log: Array.isArray(o['log']) ? (o['log'] as unknown[]).slice(-40) : [],
      notes: blankNotes(),
      hintLog: [],
    };
    if (typeof o['note'] === 'string') {
      (rec['notes'] as LabNotes).observations = o['note'];
    }
    (s['labs'] as Record<string, unknown>)[id] = rec;
  }

  const vuln = (legacy['vuln'] ?? {}) as Record<string, Record<string, unknown>>;
  for (const vk of Object.keys(vuln)) {
    const o = vuln[vk];
    if (!o) continue;
    const checks: unknown[] = [];
    if (o['knowScore']) {
      checks.push({ at: Date.now(), score: o['knowScore'], passed: !!o['knowPassed'] });
    }
    (s['vulnerabilities'] as Record<string, unknown>)[vk] = {
      conceptRead: !!o['learnRead'],
      checks,
      mastered: !!o['mastered'],
      masteredAt: o['masteredAt'] ?? null,
      writeupIds: [],
    };
  }

  for (const r of (legacy['reviews'] ?? []) as Record<string, unknown>[]) {
    if (!r) continue;
    (s['reviews'] as unknown[]).push({
      id: 'rv_' + r['vk'] + '_' + r['due'],
      vk: r['vk'],
      due: r['due'],
      type: 'auto',
      labId: (r['labId'] as string | null) ?? null,
      status: 'scheduled',
      createdAt: Date.now(),
      completedAt: null,
    });
  }

  return s;
}

/**
 * Normalise any accepted payload into the v7 shape.
 */
export function normalisePayload(payload: unknown): { state: LegacyState; shape: LegacyShape } {
  const shape = detectShape(payload);
  if (shape === 'cmc_labos_v1') {
    return { state: fromLegacy(payload as Record<string, unknown>), shape };
  }
  if (shape === 'wvlabos_state_v1') {
    return { state: migrateState(payload), shape };
  }
  return { state: defaultState(), shape };
}

/** A record that was skipped during the import. */
export interface SkippedRecord {
  kind: string;
  id: string;
  reason: string;
  value?: unknown;
}

/** The result of mapping a legacy state onto rows. */
export interface ImportPlan {
  shape: LegacyShape;
  detectedVersion: number | null;
  counts: Record<string, number>;
  skipped: SkippedRecord[];
  warnings: SkippedRecord[];
  rows: {
    labProgress: LabProgressRow[];
    notes: NoteRow[];
    hintEvents: HintEventRow[];
    attempts: AttemptRow[];
    reviews: ReviewRow[];
    vulnProgress: VulnProgressRow[];
    knowledgeChecks: KnowledgeCheckRow[];
    writeups: WriteupRow[];
    events: EventRow[];
    heat: HeatRow[];
    blindAttempts: BlindAttemptRow[];
    bookmarks: BookmarkRow[];
    preferences: PreferencesRow | null;
    session: SessionRow | null;
  };
}

interface LabProgressRow {
  labId: string;
  status: string;
  attempts: number;
  hints: number;
  time: number;
  score: number | null;
  bestScore: number | null;
  startedAt: string | null;
  solvedAt: string | null;
  blindRevealed: boolean;
  reviewDone: boolean;
}

interface NoteRow {
  labId: string;
  notes: LabNotes;
}

interface HintEventRow {
  labId: string;
  seq: number;
  label?: string;
  createdAt: string;
}

interface AttemptRow {
  clientAttemptId: string;
  labId: string | null;
  vulnerabilityKey: string | null;
  practiceMode: string;
  timeSeconds: number;
  hintsUsed: number;
  score: number | null;
  notes: Record<string, string>;
  reflection: Record<string, unknown> | null;
  createdAt: string;
}

interface ReviewRow {
  id: string;
  vulnerabilityKey: string;
  due: string;
  reviewType: string;
  labId: string | null;
  status: string;
  createdAt: string;
  completedAt: string | null;
}

interface VulnProgressRow {
  vulnerabilityKey: string;
  conceptRead: boolean;
  mastered: boolean;
  masteredAt: string | null;
}

interface KnowledgeCheckRow {
  vulnerabilityKey: string;
  score: number;
  passed: boolean;
  takenAt: string;
}

interface WriteupRow {
  legacyId: string | null;
  title: string;
  vulnerabilityKey: string | null;
  body: Record<string, string>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface EventRow {
  seq: number;
  eventType: string;
  labId: string | null;
  vulnerabilityKey: string | null;
  label: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

interface HeatRow {
  date: string;
  minutes: number;
}

interface BlindAttemptRow {
  seq: number;
  labId: string | null;
  solved: boolean;
  identified: boolean;
  family: string | null;
  createdAt: string;
}

interface BookmarkRow {
  url: string;
  title: string;
  category: string;
  createdAt: string;
}

interface PreferencesRow {
  goals: string[];
  hiddenGems: boolean;
  dailyGoalMinutes: number;
  autoStartTimer: boolean;
  showHints: boolean;
  lastPlatform: string | null;
}

interface SessionRow {
  labId: string;
  practiceMode: string;
  status: 'paused';
  startedAt: string;
  accumulatedSeconds: number;
  hintsUsed: number;
  notes: Record<string, string>;
}

/** A set of catalogue ids, used to detect records that no longer exist. */
export interface KnownIds {
  labs: Set<string>;
  vulnerabilities: Set<string>;
}

/** Epoch milliseconds → ISO-8601 UTC, or null. */
function toIso(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    const t = Date.parse(value);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  return null;
}

/** A stable, deterministic id for a legacy attempt. */
function legacyAttemptId(labId: string | null, attemptIndex: number, createdAt: number): string {
  return `legacy:${labId ?? 'none'}:${attemptIndex}:${createdAt}`;
}

/**
 * Map a normalised legacy state onto the rows the importer will write.
 *
 * `known` is used to detect records whose id is no longer in the catalogue.
 * Those are reported and written to `user_orphan_records` — never discarded.
 */
export function planImport(state: LegacyState, known: KnownIds, shape: LegacyShape): ImportPlan {
  const skipped: SkippedRecord[] = [];
  const warnings: SkippedRecord[] = [];

  const rows: ImportPlan['rows'] = {
    labProgress: [],
    notes: [],
    hintEvents: [],
    attempts: [],
    reviews: [],
    vulnProgress: [],
    knowledgeChecks: [],
    writeups: [],
    events: [],
    heat: [],
    blindAttempts: [],
    bookmarks: [],
    preferences: null,
    session: null,
  };

  // ---------- per-lab progress ----------
  const labs = (state['labs'] ?? {}) as Record<string, Record<string, unknown>>;
  for (const [labId, rec] of Object.entries(labs)) {
    if (!rec || typeof rec !== 'object') continue;

    if (!known.labs.has(labId)) {
      skipped.push({ kind: 'unknown_lab_id', id: labId, reason: 'not in catalogue' });
      continue;
    }

    let score = typeof rec['score'] === 'number' ? rec['score'] : null;
    if (score !== null && (score < 0 || score > 100)) {
      warnings.push({ kind: 'legacy_score_out_of_range', id: labId, reason: 'clamped to 0-100', value: score });
      score = Math.max(0, Math.min(100, Math.round(score)));
    }
    let bestScore = typeof rec['bestScore'] === 'number' ? rec['bestScore'] : score;
    if (bestScore !== null && (bestScore < 0 || bestScore > 100)) {
      bestScore = Math.max(0, Math.min(100, Math.round(bestScore)));
    }

    rows.labProgress.push({
      labId,
      status: String(rec['status'] ?? 'available'),
      attempts: Number(rec['attempts'] ?? 0),
      hints: Number(rec['hints'] ?? 0),
      time: Number(rec['time'] ?? 0),
      score,
      bestScore,
      startedAt: toIso(rec['startedAt']),
      solvedAt: toIso(rec['solvedAt']),
      blindRevealed: !!rec['blindRevealed'],
      reviewDone: !!rec['reviewDone'],
    });

    const notes = { ...blankNotes(), ...((rec['notes'] ?? {}) as Partial<LabNotes>) };
    if (Object.values(notes).some((v) => String(v ?? '').trim().length > 0)) {
      rows.notes.push({ labId, notes });
    }

    const hintLog = Array.isArray(rec['hintLog']) ? (rec['hintLog'] as Record<string, unknown>[]) : [];
    hintLog.forEach((h, i) => {
      rows.hintEvents.push({
        labId,
        seq: i,
        label: typeof h?.['label'] === 'string' ? h['label'] : undefined,
        createdAt: toIso(h?.['at']) ?? new Date(0).toISOString(),
      });
    });
  }

  // ---------- per-vulnerability progress ----------
  const vulns = (state['vulnerabilities'] ?? {}) as Record<string, Record<string, unknown>>;
  for (const [vk, rec] of Object.entries(vulns)) {
    if (!rec || typeof rec !== 'object') continue;

    if (!known.vulnerabilities.has(vk)) {
      skipped.push({ kind: 'unknown_vulnerability_key', id: vk, reason: 'not in catalogue' });
      continue;
    }

    rows.vulnProgress.push({
      vulnerabilityKey: vk,
      conceptRead: !!rec['conceptRead'],
      mastered: !!rec['mastered'],
      masteredAt: toIso(rec['masteredAt']),
    });

    for (const c of (Array.isArray(rec['checks']) ? (rec['checks'] as Record<string, unknown>[]) : [])) {
      rows.knowledgeChecks.push({
        vulnerabilityKey: vk,
        score: Number(c?.['score'] ?? 0),
        passed: !!c?.['passed'],
        takenAt: toIso(c?.['at']) ?? new Date(0).toISOString(),
      });
    }
  }

  // ---------- attempts ----------
  const attempts = Array.isArray(state['attempts']) ? (state['attempts'] as Record<string, unknown>[]) : [];
  attempts.forEach((a, i) => {
    if (!a) return;
    const labId = (a['labId'] as string | null) ?? null;
    const vk = (a['vk'] as string | null) ?? null;
    if (labId && !known.labs.has(labId)) {
      skipped.push({ kind: 'unknown_lab_id', id: labId, reason: 'attempt references an unknown lab' });
    }
    if (vk && !known.vulnerabilities.has(vk)) {
      skipped.push({ kind: 'unknown_vulnerability_key', id: vk, reason: 'attempt references an unknown vulnerability' });
    }
    const createdAt = toIso(a['createdAt'] ?? a['at']) ?? new Date(0).toISOString();
    rows.attempts.push({
      clientAttemptId: legacyAttemptId(labId, i, Date.parse(createdAt) || 0),
      labId,
      vulnerabilityKey: vk,
      practiceMode: String(a['practiceMode'] ?? 'intermediate'),
      timeSeconds: Number(a['time'] ?? 0),
      hintsUsed: Number(a['hints'] ?? 0),
      score: typeof a['score'] === 'number' ? a['score'] : null,
      notes: (a['notes'] ?? {}) as Record<string, string>,
      reflection: (a['reflect'] ?? null) as Record<string, unknown> | null,
      createdAt,
    });
  });

  // ---------- reviews ----------
  for (const r of Array.isArray(state['reviews']) ? (state['reviews'] as Record<string, unknown>[]) : []) {
    if (!r) continue;
    const vk = String(r['vk'] ?? '');
    if (!known.vulnerabilities.has(vk)) {
      skipped.push({ kind: 'unknown_vulnerability_key', id: vk, reason: 'review references an unknown vulnerability' });
      continue;
    }
    rows.reviews.push({
      id: String(r['id'] ?? 'rv_' + vk + '_' + r['due']),
      vulnerabilityKey: vk,
      due: String(r['due'] ?? ''),
      reviewType: String(r['type'] ?? 'knowledge_check'),
      labId: (r['labId'] as string | null) ?? null,
      status: String(r['status'] ?? 'scheduled'),
      createdAt: toIso(r['createdAt']) ?? new Date(0).toISOString(),
      completedAt: toIso(r['completedAt']),
    });
  }

  // ---------- writeups ----------
  for (const w of Array.isArray(state['writeups']) ? (state['writeups'] as Record<string, unknown>[]) : []) {
    if (!w) continue;
    rows.writeups.push({
      legacyId: typeof w['id'] === 'string' ? w['id'] : null,
      title: String(w['title'] ?? 'Untitled'),
      vulnerabilityKey: (w['vk'] as string | null) ?? null,
      body: (w['body'] ?? {}) as Record<string, string>,
      tags: Array.isArray(w['tags']) ? (w['tags'] as string[]).map(String) : [],
      createdAt: toIso(w['createdAt']) ?? new Date(0).toISOString(),
      updatedAt: toIso(w['updatedAt'] ?? w['createdAt']) ?? new Date(0).toISOString(),
    });
  }

  // ---------- activity events ----------
  const history = Array.isArray(state['history']) ? (state['history'] as Record<string, unknown>[]) : [];
  history.slice(0, 600).forEach((e, i) => {
    if (!e) return;
    const { t: _t, type: _type, labId: _labId, vk: _vk, label: _label, ...rest } = e as Record<string, unknown>;
    rows.events.push({
      seq: i,
      eventType: String(e['type'] ?? 'activity'),
      labId: (e['labId'] as string | null) ?? null,
      vulnerabilityKey: (e['vk'] as string | null) ?? null,
      label: (e['label'] as string | null) ?? null,
      payload: Object.keys(rest).length ? (rest as Record<string, unknown>) : null,
      createdAt: toIso(e['t']) ?? new Date(0).toISOString(),
    });
  });

  // ---------- heat ----------
  const heat = (state['heat'] ?? {}) as Record<string, number>;
  for (const [date, minutes] of Object.entries(heat)) {
    const m = Number(minutes);
    if (!Number.isFinite(m)) continue;
    rows.heat.push({ date, minutes: Math.round(m * 100) / 100 });
  }

  // ---------- blind attempts ----------
  const blind = (state['blind'] ?? {}) as Record<string, unknown>;
  const blindAttempts = Array.isArray(blind['attempts']) ? (blind['attempts'] as Record<string, unknown>[]) : [];
  blindAttempts.forEach((b, i) => {
    if (!b) return;
    const labId = (b['labId'] as string | null) ?? null;
    rows.blindAttempts.push({
      seq: i,
      labId,
      solved: !!b['solved'],
      identified: !!b['identified'],
      family: (b['family'] as string | null) ?? null,
      createdAt: toIso(b['at'] ?? b['createdAt']) ?? new Date(0).toISOString(),
    });
  });

  // ---------- bookmarks ----------
  const wb = (state['workbench'] ?? {}) as Record<string, unknown>;
  for (const b of Array.isArray(wb['bookmarks']) ? (wb['bookmarks'] as Record<string, unknown>[]) : []) {
    if (!b) continue;
    rows.bookmarks.push({
      url: String(b['url'] ?? ''),
      title: String(b['title'] ?? 'Bookmark'),
      category: String(b['category'] ?? 'LEARNING'),
      createdAt: toIso(b['createdAt']) ?? new Date(0).toISOString(),
    });
  }

  // ---------- preferences ----------
  const prefs = (state['preferences'] ?? {}) as Record<string, unknown>;
  rows.preferences = {
    goals: Array.isArray(prefs['goals']) ? (prefs['goals'] as string[]).map(String) : [],
    hiddenGems: !!prefs['hiddenGems'],
    dailyGoalMinutes: Number(prefs['dailyGoalMinutes'] ?? 30),
    autoStartTimer: prefs['autoStartTimer'] === undefined ? true : !!prefs['autoStartTimer'],
    showHints: !!prefs['showHints'],
    lastPlatform: (prefs['lastPlatform'] as string | null) ?? null,
  };

  // ---------- the live session ----------
  const current = state['currentSession'];
  if (current && typeof current === 'object') {
    const c = current as Record<string, unknown>;
    const labId = String(c['labId'] ?? '');
    if (labId && known.labs.has(labId)) {
      // A session that was running when the export was taken is imported as
      // PAUSED. Time spent with the browser closed is never invented.
      rows.session = {
        labId,
        practiceMode: String(c['practiceMode'] ?? 'intermediate'),
        status: 'paused',
        startedAt: toIso(c['startedAt']) ?? new Date().toISOString(),
        accumulatedSeconds: Number(c['accumulated'] ?? 0),
        hintsUsed: 0,
        notes: (c['notes'] ?? {}) as Record<string, string>,
      };
    }
  }

  const counts: Record<string, number> = {
    labs: rows.labProgress.length,
    notes: rows.notes.length,
    hintEvents: rows.hintEvents.length,
    attempts: rows.attempts.length,
    reviews: rows.reviews.length,
    writeups: rows.writeups.length,
    history: rows.events.length,
    heatDays: rows.heat.length,
    blindAttempts: rows.blindAttempts.length,
    bookmarks: rows.bookmarks.length,
    preferences: rows.preferences ? 1 : 0,
    activeSessions: rows.session ? 1 : 0,
    vulnerabilityProgress: rows.vulnProgress.length,
    knowledgeChecks: rows.knowledgeChecks.length,
  };

  return {
    shape,
    detectedVersion: typeof state['version'] === 'number' ? (state['version'] as number) : null,
    counts,
    skipped,
    warnings,
    rows,
  };
}
