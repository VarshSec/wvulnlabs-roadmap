/**
 * D1 access helpers.
 *
 * Every query in this application is a prepared statement with bound
 * parameters. There is no code path that concatenates a request value into
 * SQL.
 */

export interface Env {
  DB: D1Database;
  APP_NAME?: string;
  MAX_BODY_BYTES?: string;
  /** Registration attempts allowed per hour per IP. Defaults to 5. */
  AUTH_REGISTER_LIMIT?: string;
  /** Sign-in attempts allowed per five minutes per IP. Defaults to 10. */
  AUTH_LOGIN_LIMIT?: string;
  /** Optional: binds stored session hashes to this deployment. */
  AUTH_SESSION_PEPPER?: string;
  /** Optional: raises the GitHub API rate limit for advisory sync. */
  GITHUB_TOKEN?: string;
  /** Optional: raises the NVD API rate limit. */
  NVD_API_KEY?: string;
}

/** Run a prepared query and return all rows. */
export async function query<T = Record<string, unknown>>(
  env: Env,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const stmt = env.DB.prepare(sql);
  // D1 returns no rows when `bind()` is called with no values, so the bind is
  // skipped for a parameterless query.
  const result = params.length
    ? await stmt.bind(...(params as never[])).all<T>()
    : await stmt.all<T>();
  return result.results ?? [];
}

/** Run a prepared query and return the first row, or null. */
export async function queryOne<T = Record<string, unknown>>(
  env: Env,
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(env, sql, params);
  return rows.length > 0 ? rows[0]! : null;
}

/** Run a prepared statement that returns no rows. */
export async function execute(
  env: Env,
  sql: string,
  params: unknown[] = [],
): Promise<D1Result> {
  const stmt = env.DB.prepare(sql);
  return params.length ? stmt.bind(...(params as never[])).run() : stmt.run();
}

/**
 * Run a batch of statements as a single atomic transaction.
 * D1's `batch()` is atomic: if any statement fails, none of them apply.
 */
export async function batch(env: Env, statements: D1PreparedStatement[]): Promise<D1Result[]> {
  return env.DB.batch(statements);
}

/** Build a bound statement for use with `batch`. */
export function stmt(env: Env, sql: string, params: unknown[] = []): D1PreparedStatement {
  const prepared = env.DB.prepare(sql);
  return params.length ? prepared.bind(...(params as never[])) : prepared;
}

/** The current UTC timestamp in the format used throughout the schema. */
export function nowIso(): string {
  return new Date().toISOString();
}

/** Parse a JSON column, returning a fallback when the value is not JSON. */
export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Serialise a value for a JSON column. */
export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}
