/**
 * Catalogue API integration tests.
 *
 * These cover the public read endpoints, the input validation and the
 * SQL-injection resistance of the search parameters.
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { onRequest as labs } from '../../functions/api/v1/labs/index.js';
import { onRequest as labById } from '../../functions/api/v1/labs/[id].js';
import { onRequest as catalog } from '../../functions/api/v1/catalog.js';
import { apiRequest, applySchema, ctx, json, resetUserData, seedFixtureCatalogue, testEnv } from './helpers.js';

beforeAll(async () => {
  await applySchema();
  await seedFixtureCatalogue();
});

beforeEach(async () => {
  await resetUserData();
});

describe('GET /labs', () => {
  it('returns the catalogue without an account', async () => {
    const res = await labs(apiRequest('/labs'), testEnv(), ctx());
    expect(res.status).toBe(200);
    const body = await json<{ labs: unknown[]; total: number }>(res);
    expect(body.total).toBe(4);
    expect(body.labs.length).toBe(4);
  });

  it('filters by practice type', async () => {
    const res = await labs(apiRequest('/labs?type=blind'), testEnv(), ctx());
    const body = await json<{ labs: { id: string }[]; total: number }>(res);
    expect(body.total).toBe(1);
    expect(body.labs[0]!.id).toBe('sqli-3');
  });

  it('filters by environment', async () => {
    const res = await labs(apiRequest('/labs?env=remote'), testEnv(), ctx());
    const body = await json<{ total: number }>(res);
    expect(body.total).toBe(4);
  });

  it('searches by title', async () => {
    const res = await labs(apiRequest('/labs?q=union'), testEnv(), ctx());
    const body = await json<{ labs: { id: string }[]; total: number }>(res);
    expect(body.total).toBe(1);
    expect(body.labs[0]!.id).toBe('sqli-2');
  });

  it('paginates', async () => {
    const res = await labs(apiRequest('/labs?limit=2&offset=0'), testEnv(), ctx());
    const body = await json<{ labs: unknown[]; total: number }>(res);
    expect(body.labs.length).toBe(2);
    expect(body.total).toBe(4);
  });

  it('rejects an out-of-range limit', async () => {
    const res = await labs(apiRequest('/labs?limit=99999'), testEnv(), ctx());
    expect(res.status).toBe(400);
    const body = await json<{ error: { code: string } }>(res);
    expect(body.error.code).toBe('validation_failed');
  });

  it('rejects a non-numeric limit', async () => {
    const res = await labs(apiRequest('/labs?limit=abc'), testEnv(), ctx());
    expect(res.status).toBe(400);
  });

  it('survives a SQL injection payload in the search term', async () => {
    for (const payload of [
      "'; DROP TABLE labs; --",
      "' OR '1'='1",
      "1; DELETE FROM labs WHERE 1=1; --",
      "%' UNION SELECT * FROM users --",
    ]) {
      const res = await labs(apiRequest(`/labs?q=${encodeURIComponent(payload)}`), testEnv(), ctx());
      expect(res.status, payload).toBe(200);
      const body = await json<{ total: number }>(res);
      // The payload is treated as a literal search term, not as SQL.
      expect(body.total).toBe(0);
    }

    // The catalogue is still intact.
    const after = await labs(apiRequest('/labs'), testEnv(), ctx());
    const body = await json<{ total: number }>(after);
    expect(body.total).toBe(4);
  });

  it('survives a SQL injection payload in the platform filter', async () => {
    const res = await labs(
      apiRequest(`/labs?platform=${encodeURIComponent("portswigger' OR 1=1 --")}`),
      testEnv(),
      ctx(),
    );
    expect(res.status).toBe(200);
    const body = await json<{ total: number }>(res);
    expect(body.total).toBe(0);
  });
});

describe('GET /labs/:id', () => {
  it('returns a lab', async () => {
    const res = await labById(apiRequest('/labs/sqli-1'), testEnv(), ctx({ id: 'sqli-1' }));
    expect(res.status).toBe(200);
    const body = await json<{ lab: { id: string; title: string } }>(res);
    expect(body.lab.id).toBe('sqli-1');
    expect(body.lab.title).toBe('SQLi login bypass');
  });

  it('returns 404 for an unknown lab', async () => {
    const res = await labById(apiRequest('/labs/nope'), testEnv(), ctx({ id: 'nope' }));
    expect(res.status).toBe(404);
    const body = await json<{ error: { code: string } }>(res);
    expect(body.error.code).toBe('not_found');
  });
});

describe('GET /catalog', () => {
  it('returns the full catalogue in the shared shape', async () => {
    const res = await catalog(apiRequest('/catalog'), testEnv(), ctx());
    expect(res.status).toBe(200);
    const body = await json<{
      labs: { id: string; v: string; plat: string; type: string }[];
      vulnerabilities: { key: string }[];
      platformMeta: Record<string, { name: string }>;
    }>(res);
    expect(body.labs.length).toBe(4);
    expect(body.labs[0]!.v).toBe('sqli');
    expect(body.labs[0]!.plat).toBe('portswigger');
    expect(body.labs[0]!.type).toBe('guided');
    expect(body.vulnerabilities.length).toBe(1);
    expect(body.platformMeta['portswigger']?.name).toBe('PortSwigger');
  });

  it('is cacheable', async () => {
    const res = await catalog(apiRequest('/catalog'), testEnv(), ctx());
    expect(res.headers.get('Cache-Control')).toContain('max-age');
  });
});
