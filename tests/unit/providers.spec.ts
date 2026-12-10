/**
 * Source provider normalisation tests.
 *
 * These use representative recorded responses. The critical rules are:
 *   - a missing CVSS score is stored as NULL, never invented
 *   - a missing description is stored as NULL
 *   - official and community advisories are distinguished
 *   - a non-official host is rejected
 */

import { describe, expect, it } from 'vitest';
import { nvdProvider } from '../../functions/lib/providers/nvd.js';
import { githubProvider } from '../../functions/lib/providers/github.js';
import { owaspProvider } from '../../functions/lib/providers/owasp.js';
import { portswiggerProvider } from '../../functions/lib/providers/portswigger.js';
import { platformsProvider } from '../../functions/lib/providers/platforms.js';

const CTX = { env: {} as never, mode: 'incremental' as const };

describe('NVD provider', () => {
  const withCvss = {
    vulnerabilities: [
      {
        cve: {
          id: 'CVE-2026-0001',
          published: '2026-01-01T00:00:00.000',
          lastModified: '2026-02-01T00:00:00.000',
          vulnStatus: 'Analyzed',
          descriptions: [{ lang: 'en', value: 'A real summary.' }],
          metrics: {
            cvssMetricV31: [
              {
                cvssData: {
                  baseScore: 9.8,
                  baseSeverity: 'CRITICAL',
                  vectorString: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
                },
              },
            ],
          },
          weaknesses: [{ description: [{ value: 'CWE-89' }] }],
          configurations: [{ nodes: [{ cpeMatch: [{ criteria: 'cpe:2.3:a:x:y:1:*:*:*:*:*:*:*' }] }] }],
          references: [{ url: 'https://example.com/advisory', source: 'example', tags: ['Vendor Advisory'] }],
        },
      },
    ],
  };

  it('normalises a CVE with a CVSS metric', () => {
    const records = nvdProvider.normalize(withCvss, CTX);
    expect(records.length).toBe(1);
    const v = records[0]!.values;
    expect(v.cve_id).toBe('CVE-2026-0001');
    expect(v.summary).toBe('A real summary.');
    expect(v.cvss_score).toBe(9.8);
    expect(v.cvss_severity).toBe('CRITICAL');
    expect(v.cvss_version).toBe('3.1');
    expect(v.status).toBe('Analyzed');
    expect(JSON.parse(v.cwe_ids_json as string)).toEqual(['CWE-89']);
    expect(records[0]!.children!.length).toBe(1);
  });

  it('stores NULL, not zero, when the CVE has no CVSS metric', () => {
    const records = nvdProvider.normalize(
      {
        vulnerabilities: [
          {
            cve: {
              id: 'CVE-2026-0002',
              descriptions: [{ lang: 'en', value: 'No metrics here.' }],
              metrics: {},
            },
          },
        ],
      },
      CTX,
    );
    const v = records[0]!.values;
    expect(v.cvss_score).toBeNull();
    expect(v.cvss_severity).toBeNull();
    expect(v.cvss_version).toBeNull();
    expect(v.cvss_vector).toBeNull();
  });

  it('stores NULL when the CVE has no English description', () => {
    const records = nvdProvider.normalize(
      { vulnerabilities: [{ cve: { id: 'CVE-2026-0003', descriptions: [{ lang: 'es', value: 'x' }] } }] },
      CTX,
    );
    expect(records[0]!.values.summary).toBeNull();
  });

  it('ignores a record with no id', () => {
    expect(nvdProvider.normalize({ vulnerabilities: [{ cve: {} }] }, CTX)).toEqual([]);
  });

  it('ignores a malformed payload', () => {
    expect(nvdProvider.normalize(null, CTX)).toEqual([]);
    expect(nvdProvider.normalize('nope', CTX)).toEqual([]);
  });
});

describe('GitHub provider', () => {
  it('classifies an owner-reviewed advisory as official', () => {
    const records = githubProvider.normalize(
      [
        {
          ghsa_id: 'GHSA-xxxx-yyyy-zzzz',
          cve_id: 'CVE-2026-0001',
          summary: 'A summary',
          description: 'A description',
          severity: 'high',
          type: 'reviewed',
          html_url: 'https://github.com/advisories/GHSA-xxxx-yyyy-zzzz',
          published_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
          cvss: { score: 7.5, vector_string: 'CVSS:3.1/AV:N' },
          repository: { full_name: 'owner/repo' },
        },
      ],
      CTX,
    );
    expect(records.length).toBe(1);
    expect(records[0]!.table).toBe('github_advisories');
    expect(records[0]!.values.record_kind).toBe('official_advisory');
    expect(records[0]!.values.cvss_score).toBe(7.5);
  });

  it('classifies an unreviewed advisory as community', () => {
    const records = githubProvider.normalize(
      [{ ghsa_id: 'GHSA-aaaa-bbbb-cccc', type: 'unreviewed', severity: 'low' }],
      CTX,
    );
    expect(records[0]!.values.record_kind).toBe('community');
  });

  it('stores NULL when an advisory has no CVSS score', () => {
    const records = githubProvider.normalize([{ ghsa_id: 'GHSA-aaaa-bbbb-cccc' }], CTX);
    expect(records[0]!.values.cvss_score).toBeNull();
  });

  it('routes a repository payload to the repository table', () => {
    const records = githubProvider.normalize(
      [{ full_name: 'owner/repo', description: 'x', stargazers_count: 10, pushed_at: '2026-01-01T00:00:00Z' }],
      CTX,
    );
    expect(records[0]!.table).toBe('github_repositories');
    expect(records[0]!.values.stargazers_count).toBe(10);
  });
});

describe('OWASP provider', () => {
  it('accepts an owasp.org project page', () => {
    const records = owaspProvider.normalize(
      [{ slug: 'webgoat', name: 'OWASP WebGoat', url: 'https://owasp.org/www-project-webgoat/' }],
      CTX,
    );
    expect(records.length).toBe(1);
    expect(records[0]!.table).toBe('owasp_projects');
  });

  it('rejects a URL that is not on owasp.org', () => {
    const records = owaspProvider.normalize(
      [{ slug: 'evil', name: 'Evil', url: 'https://evil.example.com/www-project-evil/' }],
      CTX,
    );
    expect(records).toEqual([]);
  });

  it('rejects a URL that merely mentions owasp.org in a path', () => {
    const records = owaspProvider.normalize(
      [{ slug: 'evil', name: 'Evil', url: 'https://evil.example.com/owasp.org/' }],
      CTX,
    );
    expect(records).toEqual([]);
  });
});

describe('PortSwigger provider', () => {
  it('accepts a portswigger.net lab URL', () => {
    const records = portswiggerProvider.normalize(
      [{ labId: 'sqli-2', url: 'https://portswigger.net/web-security/sql-injection/lab-login-bypass', status: 200 }],
      CTX,
    );
    expect(records.length).toBe(1);
    expect(records[0]!.table).toBe('lab_sources');
    expect(records[0]!.values.source_id).toBe('portswigger');
  });

  it('rejects a URL on another host', () => {
    const records = portswiggerProvider.normalize(
      [{ labId: 'sqli-2', url: 'https://evil.example.com/lab', status: 200 }],
      CTX,
    );
    expect(records).toEqual([]);
  });

  it('records a 404 as a status, without deleting the lab', () => {
    const records = portswiggerProvider.normalize(
      [{ labId: 'sqli-2', url: 'https://portswigger.net/web-security/gone', status: 404 }],
      CTX,
    );
    expect(records[0]!.values.http_status).toBe(404);
  });
});

describe('practice-environment provider', () => {
  it('accepts a public project URL', () => {
    const records = platformsProvider.normalize(
      [{ platformId: 'webgoat', url: 'https://owasp.org/www-project-webgoat/', status: 200 }],
      CTX,
    );
    expect(records.length).toBe(1);
    expect(records[0]!.table).toBe('platform_sources');
  });

  it('skips a local-only URL — the app never claims localhost is a platform', () => {
    const records = platformsProvider.normalize(
      [{ platformId: 'local', url: 'http://localhost:8080', status: 200 }],
      CTX,
    );
    expect(records).toEqual([]);
  });
});
