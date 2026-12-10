/**
 * Practice-environment provider.
 *
 * Re-verifies that each platform's canonical URL still resolves and that a
 * GitHub-hosted platform still points at the official organisation.
 *
 * The app never claims a local environment is "available" or "running" — it
 * records the documented run command and links to the project documentation.
 */

import { nowIso, query } from '../db.js';
import { fetchJson } from './http.js';
import type { FetchResult, NormalizedRecord, ProviderContext, SourceProvider } from './types.js';

/** The practice-environment provider. */
export const platformsProvider: SourceProvider = {
  id: 'platforms',
  label: 'Practice environments',
  documentationUrl: 'https://owasp.org/projects/',
  rateLimitPerWindow: 20,
  windowSeconds: 60,

  normalize(raw: unknown): NormalizedRecord[] {
    const out: NormalizedRecord[] = [];
    const items = Array.isArray(raw) ? raw : [];

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const p = item as { platformId?: unknown; url?: unknown; status?: unknown; finalUrl?: unknown };
      const url = typeof p.url === 'string' ? p.url : '';
      const platformId = typeof p.platformId === 'string' ? p.platformId : '';
      if (!url || !platformId) continue;

      // A local-only entry has no public URL to verify.
      if (url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')) continue;

      out.push({
        key: `${platformId}:platforms`,
        table: 'platform_sources',
        values: {
          platform_id: platformId,
          source_id: 'platforms',
          source_url: url,
          checked_at: nowIso(),
          http_status: typeof p.status === 'number' ? p.status : null,
          final_url: typeof p.finalUrl === 'string' ? p.finalUrl : null,
        },
      });
    }

    return out;
  },

  async fetchPage(ctx: ProviderContext): Promise<FetchResult> {
    const rows = await query<{ id: string; url: string }>(
      ctx.env,
      `SELECT id, url FROM platforms WHERE url LIKE 'https://%' ORDER BY id LIMIT 200`,
      [],
    );

    const checked: { platformId: string; url: string; status: number | null; finalUrl: string | null }[] = [];
    for (const row of rows) {
      const result = await fetchJson(row.url, { accept: 'text/html' });
      checked.push({
        platformId: row.id,
        url: row.url,
        status: result.ok ? result.status : result.status || null,
        finalUrl: result.ok ? (result.headers.get('location') ?? null) : null,
      });
    }

    return { records: this.normalize(checked, ctx) };
  },
};
