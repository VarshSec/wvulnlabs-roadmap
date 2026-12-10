/**
 * NVD / CVE provider.
 *
 * Endpoint: https://services.nvd.nist.gov/rest/json/cves/2.0
 * Rate limit: 5 requests / 30 s without a key, 50 / 30 s with `NVD_API_KEY`.
 *
 * Sync is incremental: it asks only for records modified since the last
 * successful watermark. A missing CVSS score is stored as NULL — never
 * invented.
 */

import { nowIso, queryOne } from '../db.js';
import { assertOk, fetchJson } from './http.js';
import { ProviderError, type FetchResult, type NormalizedRecord, type ProviderContext, type SourceProvider } from './types.js';

const BASE = 'https://services.nvd.nist.gov/rest/json/cves/2.0';
const PAGE_SIZE = 2000;

/** The NVD provider. */
export const nvdProvider: SourceProvider = {
  id: 'nvd',
  label: 'NVD / CVE',
  documentationUrl: 'https://nvd.nist.gov/developers/vulnerabilities',
  rateLimitPerWindow: 5,
  windowSeconds: 30,
  requiresSecret: 'NVD_API_KEY',

  /**
   * Normalise an NVD CVE item.
   * A record with no CVSS metric yields nulls — not zeros.
   */
  normalize(raw: unknown): NormalizedRecord[] {
    const out: NormalizedRecord[] = [];
    const payload = raw as {
      vulnerabilities?: { cve?: Record<string, unknown> }[];
    };
    const items = payload?.vulnerabilities ?? [];

    for (const item of items) {
      const cve = item.cve;
      if (!cve || typeof cve.id !== 'string') continue;

      const descriptions = (cve.descriptions as { lang?: string; value?: string }[] | undefined) ?? [];
      const english = descriptions.find((d) => d.lang === 'en');
      const summary = english?.value ?? null;

      const metrics = cve.metrics as Record<string, { cvssData?: Record<string, unknown> }[] | undefined> | undefined;
      let cvssVersion: string | null = null;
      let cvssScore: number | null = null;
      let cvssSeverity: string | null = null;
      let cvssVector: string | null = null;

      // Prefer the newest metric version that carries a score.
      for (const [key, version] of [
        ['cvssMetricV40', '4.0'],
        ['cvssMetricV31', '3.1'],
        ['cvssMetricV30', '3.0'],
        ['cvssMetricV2', '2.0'],
      ] as const) {
        const list = metrics?.[key];
        if (!list || list.length === 0) continue;
        const data = list[0]?.cvssData;
        if (!data) continue;
        const baseScore = data.baseScore;
        const severity = data.baseSeverity;
        if (baseScore === undefined || baseScore === null) continue;
        cvssVersion = version;
        cvssScore = typeof baseScore === 'number' ? baseScore : Number(baseScore);
        cvssSeverity = typeof severity === 'string' ? severity : null;
        cvssVector = typeof data.vectorString === 'string' ? data.vectorString : null;
        break;
      }

      const weaknesses = (cve.weaknesses as { description?: { value?: string }[] }[] | undefined) ?? [];
      const cweIds = weaknesses
        .flatMap((w) => w.description ?? [])
        .map((d) => d.value ?? '')
        .filter((v) => v.startsWith('CWE-'));

      const configurations = cve.configurations as { nodes?: { cpeMatch?: unknown[] }[] }[] | undefined;
      const affected = (configurations ?? []).flatMap((c) => c.nodes ?? []).flatMap((n) => n.cpeMatch ?? []);

      const references = (cve.references as { url?: string; source?: string; tags?: string[] }[] | undefined) ?? [];

      const syncedAt = nowIso();

      out.push({
        key: cve.id,
        table: 'cve_records',
        values: {
          cve_id: cve.id,
          summary,
          description: summary,
          published_at: typeof cve.published === 'string' ? cve.published : null,
          last_modified_at: typeof cve.lastModified === 'string' ? cve.lastModified : null,
          status: typeof cve.vulnStatus === 'string' ? cve.vulnStatus : null,
          cvss_version: cvssVersion,
          cvss_score: cvssScore,
          cvss_severity: cvssSeverity,
          cvss_vector: cvssVector,
          cwe_ids_json: JSON.stringify(cweIds),
          affected_products_json: JSON.stringify(affected),
          source_id: 'nvd',
          synced_at: syncedAt,
        },
        children: references
          .filter((r) => typeof r.url === 'string')
          .map((r) => ({
            table: 'cve_references' as const,
            values: {
              id: `${cve.id}:${r.url}`,
              cve_id: cve.id,
              url: r.url,
              source: r.source ?? null,
              tags_json: JSON.stringify(r.tags ?? []),
              synced_at: syncedAt,
            },
          })),
      });
    }

    return out;
  },

  async fetchPage(ctx: ProviderContext): Promise<FetchResult> {
    const url = new URL(BASE);
    const params = url.searchParams;

    const cursor = ctx.cursor ? Number(ctx.cursor) : 0;
    if (!Number.isFinite(cursor) || cursor < 0) {
      throw new ProviderError('invalid_cursor', 'The stored cursor is not a valid offset.');
    }

    // Incremental mode: only records modified since the watermark.
    if (ctx.mode === 'incremental' && cursor === 0) {
      const watermark = await queryOne<{ last_modified_at: string | null }>(
        ctx.env,
        'SELECT MAX(last_modified_at) AS last_modified_at FROM cve_records',
        [],
      );
      const since = watermark?.last_modified_at;
      if (since) {
        const start = new Date(since);
        const end = new Date();
        // The API caps the window at 120 consecutive days.
        if ((end.getTime() - start.getTime()) / 86400000 > 120) {
          start.setTime(end.getTime() - 119 * 86400000);
        }
        params.set('lastModStartDate', toApiDate(start));
        params.set('lastModEndDate', toApiDate(end));
      }
    }

    params.set('resultsPerPage', String(PAGE_SIZE));
    params.set('startIndex', String(cursor));

    const headers: Record<string, string> = {};
    const key = ctx.env.NVD_API_KEY;
    if (key) headers['apiKey'] = key;

    const result = await fetchJson(url.toString(), { headers });
    assertOk(result, 'nvd');

    const body = result.body as { vulnerabilities?: unknown[]; totalResults?: number } | null;
    const records = this.normalize(body, ctx);
    const seen = Array.isArray(body?.vulnerabilities) ? body.vulnerabilities.length : 0;
    const next = cursor + seen;

    const total = body?.totalResults ?? 0;
    const nextCursor = next < total ? String(next) : undefined;

    if (nextCursor) await ctx.onCursor?.(nextCursor);

    return { records, nextCursor };
  },
};

/** `YYYY-MM-DDTHH:mm:ss.fff` in UTC — the format the NVD API expects. */
function toApiDate(d: Date): string {
  return `${d.toISOString().slice(0, 23)}`;
}
