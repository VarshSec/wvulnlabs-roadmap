/**
 * Source provider types.
 *
 * Every external integration implements this interface, so the sync pipeline
 * is identical for all of them and a failing provider cannot break the others.
 */

import type { Env } from '../db.js';

/** The context handed to a provider. */
export interface ProviderContext {
  env: Env;
  /** The cursor to continue from, if any. */
  cursor?: string;
  /** 'incremental' or 'full'. */
  mode: 'incremental' | 'full';
  /** Called after each page so the run row can persist the cursor. */
  onCursor?: (cursor: string | undefined) => Promise<void>;
}

/** A normalised record ready for storage. */
export interface NormalizedRecord {
  /** The natural key used for the upsert. */
  key: string;
  /** The table to write to. */
  table:
    | 'cve_records'
    | 'cve_references'
    | 'github_advisories'
    | 'github_repositories'
    | 'owasp_projects'
    | 'lab_sources'
    | 'platform_sources';
  /** The column values. */
  values: Record<string, unknown>;
  /** Child rows to write alongside the parent. */
  children?: { table: 'cve_references'; values: Record<string, unknown> }[];
}

/** The result of a provider fetch. */
export interface FetchResult {
  records: NormalizedRecord[];
  nextCursor?: string;
}

/** The result of a full sync run. */
export interface SyncResult {
  status: 'success' | 'partial' | 'failed';
  recordsSeen: number;
  recordsWritten: number;
  recordsSkipped: number;
  errorCode?: string;
  errorMessage?: string;
}

/** The provider interface. */
export interface SourceProvider {
  id: string;
  label: string;
  documentationUrl: string;
  /** Requests allowed per window. */
  rateLimitPerWindow: number;
  windowSeconds: number;
  /** The Workers secret this provider can use, if any. */
  requiresSecret?: string;

  /** Normalise a raw provider payload. Pure — no network. */
  normalize(raw: unknown, ctx: ProviderContext): NormalizedRecord[];

  /** Fetch one page of raw records. */
  fetchPage(ctx: ProviderContext): Promise<FetchResult>;
}

/** A provider error with a stable code. */
export class ProviderError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}
