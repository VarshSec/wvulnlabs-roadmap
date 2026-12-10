/**
 * GitHub provider.
 *
 * Endpoints:
 *   GET https://api.github.com/advisories
 *   GET https://api.github.com/repos/{owner}/{repo}
 *
 * `record_kind` distinguishes official repository advisories from repository
 * metadata and community submissions. The optional `GITHUB_TOKEN` is a
 * Workers secret and never reaches the frontend.
 */

import { nowIso, query } from '../db.js';
import { assertOk, fetchJson } from './http.js';
import type { FetchResult, NormalizedRecord, ProviderContext, SourceProvider } from './types.js';

const BASE = 'https://api.github.com';

/** The GitHub provider. */
export const githubProvider: SourceProvider = {
  id: 'github',
  label: 'GitHub',
  documentationUrl: 'https://docs.github.com/en/rest/security-advisories/global-advisories',
  rateLimitPerWindow: 60,
  windowSeconds: 3600,
  requiresSecret: 'GITHUB_TOKEN',

  /**
   * Normalise a GitHub advisory or repository payload.
   */
  normalize(raw: unknown): NormalizedRecord[] {
    const out: NormalizedRecord[] = [];
    const items = Array.isArray(raw) ? raw : [];
    const syncedAt = nowIso();

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const a = item as Record<string, unknown>;

      // A repository payload has `full_name` and no `ghsa_id`.
      if (typeof a['full_name'] === 'string' && !a['ghsa_id']) {
        out.push({
          key: String(a['full_name']),
          table: 'github_repositories',
          values: {
            full_name: a['full_name'],
            description: a['description'] ?? null,
            html_url: a['html_url'] ?? null,
            default_branch: a['default_branch'] ?? null,
            language: a['language'] ?? null,
            stargazers_count: a['stargazers_count'] ?? null,
            license: (a['license'] as { spdx_id?: string } | null)?.spdx_id ?? null,
            pushed_at: a['pushed_at'] ?? null,
            archived: a['archived'] ? 1 : 0,
            source_id: 'github',
            synced_at: syncedAt,
          },
        });
        continue;
      }

      const ghsaId = typeof a['ghsa_id'] === 'string' ? a['ghsa_id'] : null;
      if (!ghsaId) continue;

      const cvss = a['cvss'] as { score?: number; vector_string?: string } | null | undefined;
      const repo = a['repository'] as { full_name?: string } | null | undefined;

      // `type` is 'reviewed' for owner-verified advisories, 'unreviewed' for
      // community submissions. The distinction is recorded, not flattened.
      const recordKind = a['type'] === 'reviewed' ? 'official_advisory' : 'community';

      out.push({
        key: ghsaId,
        table: 'github_advisories',
        values: {
          ghsa_id: ghsaId,
          cve_id: a['cve_id'] ?? null,
          summary: a['summary'] ?? null,
          description: a['description'] ?? null,
          severity: a['severity'] ?? null,
          advisory_type: a['type'] ?? null,
          record_kind: recordKind,
          cvss_score: typeof cvss?.score === 'number' ? cvss.score : null,
          cvss_vector: cvss?.vector_string ?? null,
          repo_full_name: repo?.full_name ?? null,
          url: a['html_url'] ?? null,
          published_at: a['published_at'] ?? null,
          updated_at: a['updated_at'] ?? null,
          source_id: 'github',
          synced_at: syncedAt,
        },
      });
    }

    return out;
  },

  async fetchPage(ctx: ProviderContext): Promise<FetchResult> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const token = ctx.env.GITHUB_TOKEN;
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = new URL(`${BASE}/advisories`);
    url.searchParams.set('per_page', '100');
    url.searchParams.set('type', 'reviewed');
    if (ctx.cursor) url.searchParams.set('page', ctx.cursor);

    const result = await fetchJson(url.toString(), { headers });
    assertOk(result, 'github');

    const body = Array.isArray(result.body) ? result.body : [];
    const records = this.normalize(body, ctx);

    // The Link header carries the next page when there is one.
    const link = result.headers.get('Link') ?? '';
    const nextMatch = link.match(/[?&]page=(\d+)[^>]*>; rel="next"/);
    const nextCursor = nextMatch?.[1];

    if (nextCursor) await ctx.onCursor?.(nextCursor);

    return { records, nextCursor };
  },
};

/** The repositories this deployment tracks, for the repository-metadata sync. */
export async function trackedRepositories(env: ProviderContext['env']): Promise<string[]> {
  const rows = await query<{ repo: string }>(
    env,
    `SELECT DISTINCT repo FROM (
       SELECT json_extract(value, '$.repo_full_name') AS repo FROM github_advisories
       UNION
       SELECT json_extract(value, '$.repo') AS repo FROM catalog_meta WHERE key = 'tracked_repos'
     ) WHERE repo IS NOT NULL`,
    [],
  );
  return rows.map((r) => r.repo);
}
