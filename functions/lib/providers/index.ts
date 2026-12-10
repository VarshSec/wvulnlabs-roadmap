/**
 * Provider registry and the synchronisation orchestrator.
 *
 * The orchestrator is the single implementation used by both the manual
 * trigger (`POST /api/v1/sync/:provider`) and the scheduled Worker
 * (`functions/sync/scheduled.ts`). One implementation, two entry points.
 *
 * Guarantees:
 *   - a provider failure is recorded and never aborts the other providers
 *   - the upsert is idempotent — re-running a sync creates no duplicate rows
 *   - the catalogue's own pedagogical fields are never touched
 */

import type { Env } from '../db.js';
import { execute, nowIso, query } from '../db.js';
import { ProviderError, type NormalizedRecord, type ProviderContext, type SourceProvider, type SyncResult } from './types.js';
import { githubProvider } from './github.js';
import { nvdProvider } from './nvd.js';
import { owaspProvider } from './owasp.js';
import { platformsProvider } from './platforms.js';
import { portswiggerProvider } from './portswigger.js';

/** Every registered provider. */
export const PROVIDERS: Record<string, SourceProvider> = {
  nvd: nvdProvider,
  github: githubProvider,
  owasp: owaspProvider,
  portswigger: portswiggerProvider,
  platforms: platformsProvider,
};

/** The provider registry as plain metadata, for the status endpoint. */
export const PROVIDER_META = [
  { id: 'nvd', label: 'NVD / CVE', homepage: 'https://nvd.nist.gov', docs_url: 'https://nvd.nist.gov/developers/vulnerabilities', api_base: 'https://services.nvd.nist.gov/rest/json/cves/2.0', requires_secret: 'NVD_API_KEY' },
  { id: 'github', label: 'GitHub', homepage: 'https://github.com', docs_url: 'https://docs.github.com/en/rest', api_base: 'https://api.github.com', requires_secret: 'GITHUB_TOKEN' },
  { id: 'owasp', label: 'OWASP', homepage: 'https://owasp.org', docs_url: 'https://owasp.org/projects/', api_base: null, requires_secret: null },
  { id: 'portswigger', label: 'PortSwigger Web Security Academy', homepage: 'https://portswigger.net/web-security', docs_url: 'https://portswigger.net/web-security', api_base: null, requires_secret: null },
  { id: 'platforms', label: 'Practice environments', homepage: 'https://owasp.org/projects/', docs_url: 'https://owasp.org/projects/', api_base: null, requires_secret: null },
];

/** Ensure the `sources` registry rows exist. */
export async function ensureSources(env: Env): Promise<void> {
  const now = nowIso();
  for (const meta of PROVIDER_META) {
    await execute(
      env,
      `INSERT INTO sources (id, label, homepage, docs_url, api_base, requires_secret, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           label = excluded.label, homepage = excluded.homepage, docs_url = excluded.docs_url,
           api_base = excluded.api_base, requires_secret = excluded.requires_secret`,
      [meta.id, meta.label, meta.homepage, meta.docs_url, meta.api_base, meta.requires_secret, now],
    );
  }
}

/** Write one normalised record, idempotently. */
async function upsert(env: Env, record: NormalizedRecord): Promise<void> {
  const v = record.values;
  const syncedAt = nowIso();

  switch (record.table) {
    case 'cve_records':
      await execute(
        env,
        `INSERT INTO cve_records
           (cve_id, summary, description, published_at, last_modified_at, status,
            cvss_version, cvss_score, cvss_severity, cvss_vector, cwe_ids_json,
            affected_products_json, source_id, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (cve_id) DO UPDATE SET
             summary = excluded.summary, description = excluded.description,
             published_at = excluded.published_at, last_modified_at = excluded.last_modified_at,
             status = excluded.status, cvss_version = excluded.cvss_version,
             cvss_score = excluded.cvss_score, cvss_severity = excluded.cvss_severity,
             cvss_vector = excluded.cvss_vector, cwe_ids_json = excluded.cwe_ids_json,
             affected_products_json = excluded.affected_products_json, synced_at = excluded.synced_at`,
        [
          v['cve_id'],
          v['summary'] ?? null,
          v['description'] ?? null,
          v['published_at'] ?? null,
          v['last_modified_at'] ?? null,
          v['status'] ?? null,
          v['cvss_version'] ?? null,
          v['cvss_score'] ?? null,
          v['cvss_severity'] ?? null,
          v['cvss_vector'] ?? null,
          v['cwe_ids_json'] ?? '[]',
          v['affected_products_json'] ?? '[]',
          v['source_id'] ?? 'nvd',
          v['synced_at'] ?? syncedAt,
        ],
      );
      break;

    case 'cve_references':
      await execute(
        env,
        `INSERT INTO cve_references (id, cve_id, url, source, tags_json, synced_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [v['id'], v['cve_id'], v['url'], v['source'] ?? null, v['tags_json'] ?? '[]', v['synced_at'] ?? syncedAt],
      );
      break;

    case 'github_advisories':
      await execute(
        env,
        `INSERT INTO github_advisories
           (id, ghsa_id, cve_id, summary, description, severity, advisory_type, record_kind,
            cvss_score, cvss_vector, repo_full_name, url, published_at, updated_at, source_id, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (ghsa_id) DO UPDATE SET
             summary = excluded.summary, description = excluded.description, severity = excluded.severity,
             advisory_type = excluded.advisory_type, record_kind = excluded.record_kind,
             cvss_score = excluded.cvss_score, cvss_vector = excluded.cvss_vector,
             repo_full_name = excluded.repo_full_name, url = excluded.url,
             published_at = excluded.published_at, updated_at = excluded.updated_at, synced_at = excluded.synced_at`,
        [
          v['ghsa_id'],
          v['ghsa_id'],
          v['cve_id'] ?? null,
          v['summary'] ?? null,
          v['description'] ?? null,
          v['severity'] ?? null,
          v['advisory_type'] ?? null,
          v['record_kind'] ?? 'community',
          v['cvss_score'] ?? null,
          v['cvss_vector'] ?? null,
          v['repo_full_name'] ?? null,
          v['url'] ?? null,
          v['published_at'] ?? null,
          v['updated_at'] ?? null,
          v['source_id'] ?? 'github',
          v['synced_at'] ?? syncedAt,
        ],
      );
      break;

    case 'github_repositories':
      await execute(
        env,
        `INSERT INTO github_repositories
           (id, full_name, description, html_url, default_branch, language, stargazers_count,
            license, pushed_at, archived, source_id, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (full_name) DO UPDATE SET
             description = excluded.description, html_url = excluded.html_url,
             default_branch = excluded.default_branch, language = excluded.language,
             stargazers_count = excluded.stargazers_count, license = excluded.license,
             pushed_at = excluded.pushed_at, archived = excluded.archived, synced_at = excluded.synced_at`,
        [
          v['full_name'],
          v['full_name'],
          v['description'] ?? null,
          v['html_url'] ?? null,
          v['default_branch'] ?? null,
          v['language'] ?? null,
          v['stargazers_count'] ?? null,
          v['license'] ?? null,
          v['pushed_at'] ?? null,
          v['archived'] ? 1 : 0,
          v['source_id'] ?? 'github',
          v['synced_at'] ?? syncedAt,
        ],
      );
      break;

    case 'owasp_projects':
      await execute(
        env,
        `INSERT INTO owasp_projects
           (id, slug, name, project_url, latest_release, released_at, checked_at, http_status, source_id, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (slug) DO UPDATE SET
             name = excluded.name, project_url = excluded.project_url,
             latest_release = excluded.latest_release, released_at = excluded.released_at,
             checked_at = excluded.checked_at, http_status = excluded.http_status, synced_at = excluded.synced_at`,
        [
          v['slug'],
          v['slug'],
          v['name'],
          v['project_url'],
          v['latest_release'] ?? null,
          v['released_at'] ?? null,
          v['checked_at'] ?? syncedAt,
          v['http_status'] ?? null,
          v['source_id'] ?? 'owasp',
          v['synced_at'] ?? syncedAt,
        ],
      );
      break;

    case 'lab_sources':
      await execute(
        env,
        `INSERT INTO lab_sources
           (id, lab_id, source_id, source_url, source_type, checked_at, http_status, final_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (lab_id, source_id) DO UPDATE SET
             source_url = excluded.source_url, checked_at = excluded.checked_at,
             http_status = excluded.http_status, final_url = excluded.final_url`,
        [
          `${v['lab_id']}:${v['source_id']}`,
          v['lab_id'],
          v['source_id'],
          v['source_url'],
          v['source_type'] ?? 'lab',
          v['checked_at'] ?? syncedAt,
          v['http_status'] ?? null,
          v['final_url'] ?? null,
        ],
      );
      break;

    case 'platform_sources':
      await execute(
        env,
        `INSERT INTO platform_sources
           (id, platform_id, source_id, source_url, checked_at, http_status, final_url)
         VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (platform_id, source_id) DO UPDATE SET
             source_url = excluded.source_url, checked_at = excluded.checked_at,
             http_status = excluded.http_status, final_url = excluded.final_url`,
        [
          `${v['platform_id']}:${v['source_id']}`,
          v['platform_id'],
          v['source_id'],
          v['source_url'],
          v['checked_at'] ?? syncedAt,
          v['http_status'] ?? null,
          v['final_url'] ?? null,
        ],
      );
      break;
  }
}

/** The last successful cursor for a provider. */
async function lastCursor(env: Env, providerId: string): Promise<string | undefined> {
  const row = await query<{ next_cursor: string | null }>(
    env,
    `SELECT next_cursor FROM source_sync_runs
      WHERE source_id = ? AND next_cursor IS NOT NULL AND status IN ('success','partial','running')
      ORDER BY started_at DESC LIMIT 1`,
    [providerId],
  );
  return row[0]?.next_cursor ?? undefined;
}

/**
 * Run one provider's synchronisation.
 *
 * Never throws: a provider failure is reported in the result so the caller
 * can record it and continue with the other providers.
 */
export async function syncProvider(env: Env, providerId: string, mode: 'incremental' | 'full' = 'incremental'): Promise<SyncResult> {
  const provider = PROVIDERS[providerId];
  if (!provider) {
    return {
      status: 'failed',
      recordsSeen: 0,
      recordsWritten: 0,
      recordsSkipped: 0,
      errorCode: 'unknown_provider',
      errorMessage: `Unknown provider: ${providerId}`,
    };
  }

  let recordsSeen = 0;
  let recordsWritten = 0;
  let recordsSkipped = 0;

  try {
    await ensureSources(env);

    const cursor = mode === 'incremental' ? await lastCursor(env, providerId) : undefined;
    const ctx: ProviderContext = { env, cursor, mode };

    let page = await provider.fetchPage(ctx);
    let guard = 0;

    while (true) {
      recordsSeen += page.records.length;
      for (const record of page.records) {
        try {
          await upsert(env, record);
          recordsWritten++;
          for (const child of record.children ?? []) {
            await upsert(env, { key: String(child.values['id']), table: child.table, values: child.values });
          }
        } catch {
          recordsSkipped++;
        }
      }

      if (!page.nextCursor) break;
      guard++;
      if (guard > 50) break; // hard stop; the next run resumes from the cursor

      ctx.cursor = page.nextCursor;
      page = await provider.fetchPage(ctx);
    }

    return { status: 'success', recordsSeen, recordsWritten, recordsSkipped };
  } catch (err) {
    if (err instanceof ProviderError) {
      return {
        status: 'failed',
        recordsSeen,
        recordsWritten,
        recordsSkipped,
        errorCode: err.code,
        errorMessage: err.message,
      };
    }
    return {
      status: 'failed',
      recordsSeen,
      recordsWritten,
      recordsSkipped,
      errorCode: 'provider_error',
      errorMessage: err instanceof Error ? err.message : 'The provider failed.',
    };
  }
}

/**
 * Run every provider. A failure in one provider never stops the others.
 */
export async function syncAll(env: Env, mode: 'incremental' | 'full' = 'incremental'): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const id of Object.keys(PROVIDERS)) {
    results.push(await syncProvider(env, id, mode));
  }
  return results;
}
