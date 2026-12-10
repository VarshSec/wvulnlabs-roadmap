/**
 * Shared domain types.
 *
 * These mirror the shapes that the original single-file application kept in
 * `LAB_DB`, `WEB_VULNS`, `PLATFORMS` and friends, plus the user-progress
 * shapes from its v7 `STATE` object.
 *
 * Both the React client and the Cloudflare Pages Functions import from here so
 * the two sides can never drift.
 */

// ---------------------------------------------------------------- catalog ---

/** Practice-mode tier of a lab record. */
export type LabType = 'guided' | 'intermediate' | 'blind' | 'second' | 'ctf' | 'local';

/**
 * Classification of a catalog record.
 * `LAB` is the only type that counts as an individual lab; everything else is
 * a pool, a whole project, a box, a wargame, an assessment or a hunt.
 */
export type ResourceType =
  | 'LAB'
  | 'POOL'
  | 'PROJECT'
  | 'BOX'
  | 'WARGAME'
  | 'MISSION'
  | 'ASSESSMENT'
  | 'HUNT';

/** Access requirement for reaching a target. */
export type AccessLevel = 'FREE' | 'FREE_ACCOUNT' | 'FREEMIUM' | 'LOCAL' | 'REMOTE' | 'UNKNOWN';

/** Environment where the target runs. */
export type LabEnvironment = 'local' | 'remote';

/** Difficulty band used by the recommendation engine. */
export type Difficulty = 'intro' | 'easy' | 'apprentice' | 'medium' | 'intermediate' | 'practitioner' | 'hard' | 'expert' | 'unknown';

/** Provenance block carried by machine-generated catalog records. */
export interface LabVerification {
  status: string;
  method?: string;
  source?: string;
  checkedAt?: string;
  urlVerified?: boolean;
  titleVerified?: boolean;
  accessVerified?: boolean;
  individualChallengeVerified?: boolean;
}

/** A single practice target. */
export interface Lab {
  id: string;
  title: string;
  url: string;
  /** Canonical vulnerability key. */
  v: string;
  /** Platform id (`portswigger`, `juiceshop`, …). */
  plat: string;
  /** Platform id — alias of `plat`, kept for catalogue parity. */
  platformId?: string;
  /** Canonical vulnerability id (usually equal to `v`). */
  vulnerabilityId?: string;
  /** Family / category id. */
  familyId?: string | null;
  category?: string | null;
  subtype?: string;
  /** The vulnerability name, mirrored from the catalogue for display. */
  vulnerability?: string;
  technology?: string;
  tech?: string;
  difficulty?: Difficulty;
  diff?: Difficulty;
  type: LabType;
  acc?: AccessLevel;
  est?: number;
  estimatedMinutes?: number;
  environment?: LabEnvironment;
  local?: boolean;
  resourceType: ResourceType;
  resourceNote?: string;
  individualChallenge?: boolean;
  objective?: string;
  obj?: string;
  attackSurface?: string[];
  as?: string[];
  /** Blind brief — the label-free description shown in blind mode. */
  blind?: string;
  /** Curriculum day (only present on the hand-authored tier). */
  day?: number;
  /** Curriculum day — alias of `day`. */
  curriculumDay?: number;
  tier?: 'mainstream' | 'opensource' | 'obscure';
  tags?: string[];
  variantId?: string | null;
  techniqueIds?: string[];
  linked?: boolean;
  verified?: boolean;
  verifiedSource?: string;
  verificationDate?: string;
  verification?: LabVerification;
  platformUrl?: string;
  topicUrl?: string;
  /** Local run command for self-hosted targets. */
  cmd?: string;
  quality?: number;
  /** Source catalogue a record came from (PortSwigger, OWASP, …). */
  sourceId?: string;
  sourceUrl?: string;
}

/** A vulnerability class in the curriculum. */
export interface Vulnerability {
  key: string;
  name: string;
  day?: number;
  tag: string;
  /** Knowledge-graph prerequisites (other vulnerability keys). */
  kg: string[];
  summary: string;
  points: string[];
  quiz: QuizQuestion[];
  /** Canonical taxonomy id when the record has no lab backing. */
  canonicalOnly?: boolean;
}

/** A knowledge-check question. */
export interface QuizQuestion {
  q: string;
  opts: string[];
  /** Index into `opts`. */
  a: number;
}

/** A vulnerability family / taxonomy category. */
export interface Category {
  id: string;
  name: string;
  order: number;
  desc: string;
}

/** A directory entry for a practice platform. */
export interface Platform {
  n: string;
  u: string;
  /** ONLINE_LAB | VULN_APP | API_LAB | CTF | WARGAME | … */
  t: string;
  a: AccessLevel;
  web: 0 | 1;
  note: string;
  /** Count of catalog labs that reference this platform (computed). */
  labCount?: number;
  /** Count of solved labs for the current user (computed). */
  solvedCount?: number;
}

/** Display metadata for a platform id. */
export interface PlatformMeta {
  name: string;
  c: string;
}

/** A curated resource exposed through the web workbench. */
export interface WorkbenchResource {
  id: string;
  title: string;
  url: string;
  category: 'LEARNING' | 'REFERENCE' | 'TOOLS' | 'API' | 'RESEARCH';
  iframeAllowed: boolean | 'unknown';
  /** Safe to show in blind mode (carries no vulnerability-specific hint). */
  neutral: boolean;
  vulns?: string[];
}

/** An attack variant of a vulnerability. */
export interface Variant {
  id: string;
  vulnerabilityId: string;
  name: string;
  note?: string;
}

/** A technique used to exploit a vulnerability. */
export interface Technique {
  id: string;
  name: string;
  note?: string;
}

/** A multi-step attack chain. */
export interface AttackChain {
  id: string;
  title: string;
  difficulty: string;
  est: number;
  targetId: string;
  objective: string;
  links: string[];
  steps: { n: string; t: string; d: string }[];
  why: string;
}

/** A hunting methodology stage. */
export interface HuntStage {
  id: string;
  num: string;
  name: string;
  goal: string;
  mindset: string;
  look: string[];
  mistakes: string[];
  vulns: string[];
  exercise: string;
}

/** An open-ended hunting engagement. */
export interface Hunt {
  id: string;
  title: string;
  url: string;
  v: string;
  plat: string;
  stage: string;
  skills: string[];
  technology?: string;
  objective: string;
  difficulty?: string;
  est?: number;
  cmd?: string;
  verifiedSource?: string;
}

/** A blind assessment. */
export interface Assessment {
  id: string;
  title: string;
  objective: string;
  difficulty?: string;
  est?: number;
  phases?: { id: string; name: string; desc: string }[];
}

/** A bug-hunting target. */
export interface BugHunterTarget {
  id: string;
  title: string;
  url: string;
  objective: string;
  difficulty?: string;
  est?: number;
}

/** The full shared catalogue. */
export interface Catalog {
  labs: Lab[];
  vulnerabilities: Vulnerability[];
  categories: Category[];
  platforms: Platform[];
  platformMeta: Record<string, PlatformMeta>;
  variants: Variant[];
  techniques: Technique[];
  chains: AttackChain[];
  huntStages: HuntStage[];
  hunts: Hunt[];
  assessments: Assessment[];
  bugHunterTargets: BugHunterTarget[];
  workbenchResources: WorkbenchResource[];
  vulnCategory: Record<string, string>;
  vulnTech: Record<string, string[]>;
  topicUrls: Record<string, string>;
  briefs: Record<string, VulnerabilityBrief>;
  hints: Record<string, string[]>;
  methods: Record<string, string>;
  masteryWeights: Record<string, number>;
  reviewSteps: number[];
  reviewTypes: ReviewType[];
}

/** A vulnerability briefing (nine attacker-oriented sections). */
export interface VulnerabilityBrief {
  what?: string;
  mindset?: string;
  look?: string[];
  variants?: string[];
  discover?: string[];
  exploit?: string;
  impact?: string;
  defense?: string[];
  test?: string[];
  related?: string[];
}

// ----------------------------------------------------------- user progress ---

export type LabStatus = 'available' | 'in_progress' | 'solved' | 'failed';

/** The six structured note fields a lab carries. */
export interface LabNotes {
  hypothesis: string;
  observations: string;
  requests: string;
  payloads: string;
  endpoints: string;
  evidence: string;
}

/** Progress for one lab, for one user. */
export interface LabProgress {
  status: LabStatus;
  attempts: number;
  hints: number;
  time: number;
  score: number | null;
  bestScore: number | null;
  startedAt: number | null;
  solvedAt: number | null;
  blindRevealed: boolean;
  reviewDone: boolean;
  notes: LabNotes;
  log: { t: string; m: string }[];
  hintLog: HintEvent[];
}

/** A recorded hint usage. */
export interface HintEvent {
  at: number;
  index?: number;
  label?: string;
  text?: string;
}

/** Progress for one vulnerability, for one user. */
export interface VulnerabilityProgress {
  conceptRead: boolean;
  checks: KnowledgeCheck[];
  mastered: boolean;
  masteredAt: number | null;
  writeupIds: string[];
}

/** A knowledge-check result. */
export interface KnowledgeCheck {
  at: number;
  score: number;
  passed: boolean;
}

/** Post-solve reflection captured with an attempt. */
export interface Reflection {
  found?: boolean;
  rootcause?: boolean;
  surface?: boolean;
  method?: boolean;
  payload?: boolean;
  impact?: boolean;
  why?: string;
}

/** A recorded practice attempt. */
export interface Attempt {
  clientAttemptId: string;
  labId: string | null;
  vk: string;
  time: number;
  hints: number;
  score: number | null;
  practiceMode: PracticeMode;
  notes?: Partial<LabNotes>;
  reflect?: Reflection;
  createdAt: number;
}

/** The three practice modes the app distinguishes. */
export type PracticeMode = 'guided' | 'intermediate' | 'blind';

export type ReviewType =
  | 'knowledge_check'
  | 'blind_lab'
  | 'mini_challenge'
  | 'attack_decision'
  | 'vuln_identification';

export type ReviewStatus = 'scheduled' | 'completed' | 'skipped';

/** A scheduled spaced-repetition review. */
export interface Review {
  id: string;
  vk: string;
  due: string;
  type: ReviewType;
  labId: string | null;
  status: ReviewStatus;
  createdAt: number;
  completedAt: number | null;
}

/** A personal knowledge-base entry. */
export interface Writeup {
  id: string;
  title: string;
  vk: string | null;
  body: Record<string, string>;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

/** A meaningful activity event. */
export interface HistoryEvent {
  t: number;
  type: string;
  labId?: string;
  vk?: string;
  label?: string;
  [key: string]: unknown;
}

/** User preferences. */
export interface Preferences {
  goals: string[];
  hiddenGems: boolean;
  dailyGoalMinutes: number;
  autoStartTimer: boolean;
  showHints: boolean;
  lastPlatform: string | null;
  seeded: boolean;
  blindRecent: string[];
  blindLastTargetId: string | null;
}

/** Blind-practice state. */
export interface BlindState {
  attempts: BlindAttempt[];
  recent: string[];
  lastTargetId: string | null;
}

/** A blind-practice attempt. */
export interface BlindAttempt {
  labId: string;
  solved: boolean;
  identified: boolean;
  family?: string;
  at: number;
}

/** A workbench bookmark. */
export interface Bookmark {
  url: string;
  title: string;
  category: string;
  createdAt: number;
}

/** The live practice session. */
export interface PracticeSession {
  id: string;
  labId: string;
  practiceMode: PracticeMode;
  status: 'active' | 'paused' | 'completed' | 'abandoned';
  startedAt: number;
  accumulatedSeconds: number;
  runningSince: number | null;
  hintsUsed: number;
  notes: Partial<LabNotes>;
  evidence: EvidenceEntry[];
  createdAt: number;
  completedAt: number | null;
  score: number | null;
  reflection: Reflection | null;
}

/** A structured evidence entry captured during a session. */
export interface EvidenceEntry {
  type: string;
  value: string;
  at?: number;
}

/** The full user progress snapshot handed to the engines. */
export interface Progress {
  labs: Record<string, LabProgress>;
  vulnerabilities: Record<string, VulnerabilityProgress>;
  attempts: Attempt[];
  reviews: Review[];
  writeups: Writeup[];
  history: HistoryEvent[];
  preferences: Preferences;
  heat: Record<string, number>;
  blind: BlindState;
  bookmarks: Bookmark[];
  currentSession: PracticeSession | null;
}

// -------------------------------------------------------------- engine out ---

/** One mastery dimension. */
export interface MasteryBars {
  concept: number;
  guided: number;
  practical: number;
  blind: number;
  explanation: number;
  retention: number;
}

/** A computed mastery snapshot for one vulnerability. */
export interface MasterySnapshot {
  vk: string;
  score: number;
  bars: MasteryBars;
  reqs: Record<string, boolean>;
  mastered: boolean;
  missing: string[];
  avgScore: number;
  counts: {
    guided: number;
    guidedTotal: number;
    inter: number;
    interTotal: number;
    blind: number;
    blindTotal: number;
    second: number;
    secondTotal: number;
    total: number;
    solved: number;
  };
  hintHeavy: boolean;
  checkBest: number;
  reviewsDone: number;
}

/** A detected weakness. */
export interface Weakness {
  id: string;
  vk: string;
  cat: string;
  catLabel: string;
  vuln: string;
  why: string;
  actions: string[];
  severity: 'high' | 'medium' | 'low';
  stats: {
    solved: number;
    attempted: number;
    failed: number;
    avgScore: number;
    hintDep: number;
    blindSolved: number;
    blindTotal: number;
    blindTried: number;
  };
}

/** The current progression stage for a vulnerability. */
export interface ProgressionStage {
  id: 'LEARN' | 'GUIDED' | 'INTERMEDIATE' | 'BLIND' | 'SECOND' | 'EXPLAIN' | 'RETENTION' | 'DONE';
  label: string;
  hint: string;
}

/** The recommendation the engine produced. */
export interface Recommendation {
  lab: Lab | null;
  chain?: AttackChain;
  review?: Review;
  reason: string;
  priority: 'HIGH' | 'NORMAL';
  weakness: string;
  recommendedDifficulty: string;
  practiceType: string;
}

/** The seven-part score breakdown. */
export interface ScoreParts {
  time: number;
  hints: number;
  independence: number;
  discovery: number;
  technique: number;
  evidence: number;
  explanation: number;
}

/** A computed score. */
export interface ScoreResult {
  total: number;
  parts: ScoreParts;
}

/** A score verdict band. */
export interface ScoreVerdict {
  label: string;
  color: string;
}

/** Dashboard statistics — every value is computed from real records. */
export interface DashboardStats {
  totalLabs: number;
  totalPractices: number;
  solved: number;
  failed: number;
  inProgress: number;
  blindSolved: number;
  noHintSolved: number;
  avgScore: number;
  mastered: number;
  masteryPercent: number;
  totalMasterable: number;
  streakDays: number;
  platformsThisWeek: number;
  activeSession: PracticeSession | null;
  dueReviews: number;
  weekMinutes: number;
  lastSyncAt: string | null;
}
