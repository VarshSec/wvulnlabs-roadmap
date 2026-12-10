/**
 * Integration test helpers.
 *
 * The Pages Functions are called directly with a synthetic `Request` and the
 * real Workers `env`, so every test exercises the actual handler code
 * against a real D1 database.
 */

import { env as workersEnv } from 'cloudflare:workers';
import type { Env } from '../../functions/lib/db.js';
import { MIGRATION_STATEMENTS } from './generated-schema.js';

/**
 * The migration statements, generated at config time from the files in
 * `migrations/`. The Workers runtime has no filesystem, so the SQL is
 * compiled into the bundle instead of being read at test time.
 */
export function migrationStatements(): string[] {
  return MIGRATION_STATEMENTS;
}

/**
 * Apply the schema.
 *
 * Each statement is run on its own: D1's `exec()` splits its input on
 * newlines and therefore cannot run a multi-line statement.
 */
export async function applySchema(): Promise<void> {
  for (const statement of MIGRATION_STATEMENTS) {
    await testEnv().DB.prepare(statement).run();
  }
}

/** Remove every row from the user tables, keeping the catalogue. */
export async function resetUserData(): Promise<void> {
  const tables = [
    'user_backups',
    'user_orphan_records',
    'cli_history',
    'workbench_tabs',
    'bookmarks',
    'blind_attempts',
    'practice_heat',
    'activity_events',
    'writeups',
    'scheduled_reviews',
    'practice_attempts',
    'practice_sessions',
    'knowledge_checks',
    'user_vulnerability_progress',
    'hint_events',
    'user_notes',
    'user_lab_progress',
    'user_preferences',
    'sessions',
    'users',
    'rate_limits',
  ];
  for (const t of tables) {
    await testEnv().DB.prepare(`DELETE FROM ${t}`).run();
  }
}

/** Insert a small, deterministic catalogue for the tests to work against. */
export async function seedFixtureCatalogue(): Promise<void> {
  const now = new Date().toISOString();

  await testEnv().DB.prepare(
    `INSERT INTO categories (id, name, description, sort_order) VALUES (?, ?, ?, ?)`,
  )
    .bind('injection', 'Injection', '', 1)
    .run();

  for (const [id, name] of [
    ['portswigger', 'PortSwigger'],
    ['dvwa', 'OWASP DVWA'],
  ] as const) {
    await testEnv().DB.prepare(
      `INSERT INTO platforms (id, name, url, platform_type, access_level, is_web, note, color, created_at, updated_at)
       VALUES (?, ?, ?, 'ONLINE_LAB', 'FREE', 1, '', '#4ee08a', ?, ?)`,
    )
      .bind(id, name, `https://example.invalid/${id}`, now, now)
      .run();
  }

  await testEnv().DB.prepare(
    `INSERT INTO vulnerabilities (id, name, tag, family_id, curriculum_day, summary, points_json, quiz_json, hints_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, '[]', '[]', '[]', ?, ?)`,
  )
    .bind('sqli', 'SQL Injection', 'SQLi', 'injection', 4, 'Injection into a query.', now, now)
    .run();

  const labs: [string, string, string, string][] = [
    ['sqli-1', 'SQLi login bypass', 'guided', 'sqli-1'],
    ['sqli-2', 'SQLi UNION extraction', 'intermediate', 'sqli-2'],
    ['sqli-3', 'SQLi blind discovery', 'blind', 'sqli-3'],
    ['xss-1', 'Reflected XSS', 'intermediate', 'xss-1'],
  ];

  for (const [id, title, type] of labs) {
    await testEnv().DB.prepare(
      `INSERT INTO labs
         (id, title, url, vulnerability_id, family_id, platform_id, platform_name, resource_type,
          lab_type, difficulty, estimated_minutes, environment, is_local, individual_challenge,
          objective, tags_json, technique_ids_json, is_linked, is_verified, created_at, updated_at)
       VALUES (?, ?, ?, 'sqli', 'injection', 'portswigger', 'PortSwigger', 'LAB',
               ?, 'intermediate', 30, 'remote', 0, 1, ?, '[]', '[]', 1, 1, ?, ?)`,
    )
      .bind(id, title, `https://example.invalid/${id}`, type, `Objective for ${title}.`, now, now)
      .run();
  }
}

/** The test environment. */
export function testEnv(): Env {
  return workersEnv as unknown as Env;
}
/** A minimal `ExecutionContext` with route params. */
export function ctx(params: Record<string, string> = {}) {
  return { params, waitUntil: () => {}, passThroughOnException: () => {} };
}

/** Build a request against the API. */
export function apiRequest(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
): Request {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers ?? {}) };

  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (options.cookie) headers['Cookie'] = options.cookie;

  return new Request(`https://wvlabos.test/api/v1${path}`, { method, headers, body });
}

/** Extract the `Set-Cookie` headers from a response. */
export function setCookies(response: Response): string[] {
  const raw = response.headers.getSetCookie?.() ?? [];
  return raw;
}

/** Build a Cookie header from a response's Set-Cookie headers. */
export function cookieHeader(response: Response): string {
  return setCookies(response)
    .map((c) => c.split(';')[0]!)
    .join('; ');
}

/** Read the CSRF cookie value from a response. */
export function csrfFrom(response: Response): string {
  for (const c of setCookies(response)) {
    if (c.startsWith('csrf=')) return decodeURIComponent(c.slice('csrf='.length).split(';')[0]!);
  }
  return '';
}

/** Read the session cookie value from a response. */
export function sessionFrom(response: Response): string {
  for (const c of setCookies(response)) {
    if (c.startsWith('wv_session=')) return decodeURIComponent(c.slice('wv_session='.length).split(';')[0]!);
  }
  return '';
}

/** Parse a JSON response body. */
export async function json<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
