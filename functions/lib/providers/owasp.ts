/**
 * OWASP provider.
 *
 * Resolves OWASP project names to their canonical `owasp.org/www-project-*`
 * URLs and records the project's latest release where the project publishes
 * one at a stable location.
 *
 * No OWASP prose is copied into the application — the app links and
 * attributes, it does not republish.
 */

import { nowIso, query } from '../db.js';
import { fetchJson } from './http.js';
import type { FetchResult, NormalizedRecord, ProviderContext, SourceProvider } from './types.js';

/** The canonical OWASP project pages this app references. */
export const OWASP_PROJECTS: { slug: string; name: string; url: string }[] = [
  { slug: 'web-security-testing-guide', name: 'OWASP Web Security Testing Guide', url: 'https://owasp.org/www-project-web-security-testing-guide/' },
  { slug: 'application-security-verification-standard', name: 'OWASP ASVS', url: 'https://owasp.org/www-project-application-security-verification-standard/' },
  { slug: 'top-ten', name: 'OWASP Top 10', url: 'https://owasp.org/www-project-top-ten/' },
  { slug: 'cheat-sheets', name: 'OWASP Cheat Sheet Series', url: 'https://owasp.org/www-project-cheat-sheets/' },
  { slug: 'juice-shop', name: 'OWASP Juice Shop', url: 'https://owasp.org/www-project-juice-shop/' },
  { slug: 'webgoat', name: 'OWASP WebGoat', url: 'https://owasp.org/www-project-webgoat/' },
  { slug: 'mutillidae', name: 'OWASP Mutillidae II', url: 'https://owasp.org/www-project-mutillidae/' },
  { slug: 'crapi', name: 'OWASP crAPI', url: 'https://owasp.org/www-project-crapi/' },
  { slug: 'nodegoat', name: 'OWASP NodeGoat', url: 'https://owasp.org/www-project-nodegoat/' },
  { slug: 'railsgoat', name: 'OWASP RailsGoat', url: 'https://owasp.org/www-project-railsgoat/' },
  { slug: 'security-shepherd', name: 'OWASP Security Shepherd', url: 'https://owasp.org/www-project-security-shepherd/' },
  { slug: 'wrongsecrets', name: 'OWASP WrongSecrets', url: 'https://owasp.org/www-project-wrongsecrets/' },
  { slug: 'security-ninjas', name: 'OWASP Security Ninjas', url: 'https://owasp.org/www-project-security-ninjas/' },
  { slug: 'api-security', name: 'OWASP API Security', url: 'https://owasp.org/www-project-api-security/' },
  { slug: 'mass-assignment', name: 'OWASP Mass Assignment', url: 'https://owasp.org/www-project-cheat-sheets/' },
];

/** The OWASP provider. */
export const owaspProvider: SourceProvider = {
  id: 'owasp',
  label: 'OWASP',
  documentationUrl: 'https://owasp.org/projects/',
  rateLimitPerWindow: 30,
  windowSeconds: 60,

  /**
   * Normalise the known project list. The URL is only accepted when it points
   * at an `owasp.org` project host.
   */
  normalize(raw: unknown): NormalizedRecord[] {
    const out: NormalizedRecord[] = [];
    const items = Array.isArray(raw) ? raw : [];
    const syncedAt = nowIso();

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const p = item as { slug?: unknown; name?: unknown; url?: unknown; latest_release?: unknown; released_at?: unknown };
      const url = typeof p.url === 'string' ? p.url : '';
      if (!url) continue;

      let host: string;
      try {
        host = new URL(url).hostname.toLowerCase();
      } catch {
        continue;
      }
      // Only the official OWASP host is accepted.
      if (host !== 'owasp.org' && !host.endsWith('.owasp.org')) continue;

      out.push({
        key: String(p.slug ?? url),
        table: 'owasp_projects',
        values: {
          slug: String(p.slug ?? url),
          name: String(p.name ?? url),
          project_url: url,
          latest_release: typeof p.latest_release === 'string' ? p.latest_release : null,
          released_at: typeof p.released_at === 'string' ? p.released_at : null,
          checked_at: syncedAt,
          source_id: 'owasp',
          synced_at: syncedAt,
        },
      });
    }

    return out;
  },

  async fetchPage(ctx: ProviderContext): Promise<FetchResult> {
    // The canonical project list is the source of truth; the network call only
    // confirms that each project page still resolves.
    const records: NormalizedRecord[] = [];

    for (const project of OWASP_PROJECTS) {
      const result = await fetchJson(project.url, { accept: 'text/html' });
      if (!result.ok) continue;
      records.push(
        ...this.normalize(
          [{ slug: project.slug, name: project.name, url: project.url }],
          ctx,
        ),
      );
    }

    return { records };
  },
};

/** The OWASP project list, from the catalogue when it has been seeded. */
export async function catalogProjects(env: ProviderContext['env']): Promise<{ slug: string; name: string; url: string }[]> {
  const rows = await query<{ id: string; name: string; url: string }>(
    env,
    `SELECT id, name, url FROM platforms WHERE id LIKE 'owasp-%' OR url LIKE 'https://owasp.org/%' LIMIT 200`,
    [],
  );
  return rows.map((r) => ({ slug: r.id, name: r.name, url: r.url }));
}
