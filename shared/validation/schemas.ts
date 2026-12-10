/**
 * Shared request/response schemas.
 *
 * The same schemas validate on the client (for immediate feedback) and on the
 * server (as the actual enforcement). The server never trusts the client.
 */

import { z } from 'zod';

export const practiceModeSchema = z.enum(['guided', 'intermediate', 'blind']);

export const labStatusSchema = z.enum(['available', 'in_progress', 'solved', 'failed']);

export const reviewTypeSchema = z.enum([
  'knowledge_check',
  'blind_lab',
  'mini_challenge',
  'attack_decision',
  'vuln_identification',
]);

export const notesSchema = z.object({
  hypothesis: z.string().max(20000).optional(),
  observations: z.string().max(20000).optional(),
  requests: z.string().max(20000).optional(),
  payloads: z.string().max(20000).optional(),
  endpoints: z.string().max(20000).optional(),
  evidence: z.string().max(20000).optional(),
});

export const reflectionSchema = z.object({
  found: z.boolean().optional(),
  rootcause: z.boolean().optional(),
  surface: z.boolean().optional(),
  method: z.boolean().optional(),
  payload: z.boolean().optional(),
  impact: z.boolean().optional(),
  why: z.string().max(4000).optional(),
});

/** Register an account. */
export const registerSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(10).max(512),
});

/** Sign in. */
export const loginSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(512),
});

/** Search / filter the catalogue. */
export const labQuerySchema = z.object({
  q: z.string().max(200).optional(),
  type: z.string().max(40).optional(),
  status: z.string().max(40).optional(),
  env: z.string().max(40).optional(),
  platform: z.string().max(80).optional(),
  vuln: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
  sort: z.enum(['relevance', 'title', 'difficulty', 'minutes']).optional(),
});

/** Start a practice session. */
export const startSessionSchema = z.object({
  labId: z.string().min(1).max(120),
  practiceMode: practiceModeSchema.optional(),
  startTimer: z.boolean().optional(),
});

/** Update a practice session. */
export const updateSessionSchema = z.object({
  status: z.enum(['active', 'paused', 'abandoned']).optional(),
  accumulatedSeconds: z.number().int().min(0).max(60 * 60 * 24 * 30).optional(),
  notes: notesSchema.optional(),
  evidence: z
    .array(
      z.object({
        type: z.string().max(40),
        value: z.string().max(20000),
        at: z.number().optional(),
      }),
    )
    .max(200)
    .optional(),
});

/** Complete a practice session. */
export const completeSessionSchema = z.object({
  reflection: reflectionSchema.optional(),
  notes: notesSchema.optional(),
  clientAttemptId: z.string().min(8).max(120).optional(),
});

/** Record an attempt directly. */
export const attemptSchema = z.object({
  clientAttemptId: z.string().min(8).max(120),
  labId: z.string().max(120).nullable().optional(),
  vulnerabilityKey: z.string().max(80).nullable().optional(),
  practiceMode: practiceModeSchema.optional(),
  timeSeconds: z.number().int().min(0).max(60 * 60 * 24 * 30).optional(),
  hintsUsed: z.number().int().min(0).max(1000).optional(),
  score: z.number().int().min(0).max(100).nullable().optional(),
  notes: notesSchema.optional(),
  reflection: reflectionSchema.optional(),
});

/** Record a hint usage. */
export const hintSchema = z.object({
  sessionId: z.string().max(120).optional(),
  labId: z.string().min(1).max(120),
  index: z.number().int().min(0).max(100).optional(),
  label: z.string().max(40).optional(),
});

/** Update lab notes. */
export const saveNotesSchema = z.object({
  labId: z.string().min(1).max(120),
  notes: notesSchema,
});

/** Create or update a writeup. */
export const writeupSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().min(1).max(300),
  vulnerabilityKey: z.string().max(80).nullable().optional(),
  body: z.record(z.string().max(40), z.string().max(20000)).optional(),
  tags: z.array(z.string().max(60)).max(40).optional(),
});

/** Update a writeup. */
export const writeupUpdateSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  vulnerabilityKey: z.string().max(80).nullable().optional(),
  body: z.record(z.string().max(40), z.string().max(20000)).optional(),
  tags: z.array(z.string().max(60)).max(40).optional(),
});

/** Add or remove a bookmark. */
export const bookmarkSchema = z.object({
  url: z.string().min(1).max(2000),
  title: z.string().min(1).max(300),
  category: z.string().max(60).optional(),
});

/** Update preferences. */
export const preferencesSchema = z.object({
  goals: z.array(z.string().max(80)).max(10).optional(),
  hiddenGems: z.boolean().optional(),
  dailyGoalMinutes: z.number().int().min(0).max(1440).optional(),
  autoStartTimer: z.boolean().optional(),
  showHints: z.boolean().optional(),
  lastPlatform: z.string().max(80).nullable().optional(),
  defaultPracticeMode: practiceModeSchema.optional(),
});

/** Complete or skip a review. */
export const reviewActionSchema = z.object({
  action: z.enum(['complete', 'skip']).optional(),
});

/** Import a legacy backup. */
export const importSchema = z.object({
  mode: z.enum(['merge', 'replace']).default('merge'),
  confirm: z.boolean().default(false),
  backupId: z.string().max(120).optional(),
  payload: z.unknown(),
});

/** Trigger a source synchronisation. */
export const syncSchema = z.object({
  mode: z.enum(['incremental', 'full']).default('incremental'),
});
