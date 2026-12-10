/**
 * PortSwigger provider.
 *
 * PortSwigger publishes no public JSON API for its lab catalogue, so this
 * provider is a **link checker**, not a catalogue crawler. It takes the
 * canonical URLs that are already in the catalogue and confirms that each one
 * still resolves, recording the status and the final URL.
 *
 * No lab instructions, solutions or answer keys are fetched or stored.
 */

import { nowIso, query } from '../db.js';
import { fetchJson } from './http.js';
import type { FetchResult, NormalizedRecord, ProviderContext, SourceProvider } from './types.js';

/** The PortSwigger provider. */
export const portswiggerProvider: SourceProvider = {
  id: 'portswigger',
  label: 'PortSwigger Web Security Academy',
  documentationUrl: 'https://portswigger.net/web-security',
  rateLimitPerWindow: 20,
  windowSeconds: 60,

  /** Normalise a link-check result into a `lab_sources` row. */
  normalize(raw: unknown): NormalizedRecord[] {
    const out: NormalizedRecord[] = [];
    const items = Array.isArray(raw) ? raw : [];

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const r = item as { labId?: unknown; url?: unknown; status?: unknown; finalUrl?: unknown };
      const url = typeof r.url === 'string' ? r.url : '';
      const labId = typeof r.labId === 'string' ? r.labId : '';
      if (!url || !labId) continue;

      let host: string;
      try {
        host = new URL(url).hostname.toLowerCase();
      } catch {
        continue;
      }
      // Only the official host is accepted.
      if (!host.endsWith('portswigger.net')) continue;

      out.push({
        key: `${labId}:portswigger`,
        table: 'lab_sources',
        values: {
          lab_id: labId,
          source_id: 'portswigger',
          source_url: url,
          source_type: 'lab',
          checked_at: nowIso(),
          http_status: typeof r.status === 'number' ? r.status : null,
          final_url: typeof r.finalUrl === 'string' ? r.finalUrl : null,
        },
      });
    }

    return out;
  },

  async fetchPage(ctx: ProviderContext): Promise<FetchResult> {
    // Only the URLs already in the catalogue are checked.
    const rows = await query<{ id: string; url: string }>(
      ctx.env,
      `SELECT id, url FROM labs WHERE url LIKE 'https://portswigger.net/%' ORDER BY id LIMIT 300`,
      [],
    );

    const checked: { labId: string; url: string; status: number | null; finalUrl: string | null }[] = [];
    for (const row of rows) {
      const result = await fetchJson(row.url, { accept: 'text/html' });
      checked.push({
        labId: row.id,
        url: row.url,
        status: result.ok ? result.status : result.status || null,
        finalUrl: result.ok ? result.headers.get('x-final-url') : null,
      });
    }

    return { records: this.normalize(checked, ctx) };
  },
};
