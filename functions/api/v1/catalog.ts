/**
 * GET /api/v1/catalog — the shared catalogue.
 *
 * Read-only and public: the catalogue, the search index and every practice
 * target are readable without an account.
 */

import type { Env } from '../../lib/db.js';
import { handle, json } from '../../lib/http.js';
import { getCatalogue } from '../../lib/repositories/catalog.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const catalog = await getCatalogue(env);
  return json(catalog, 200, { 'Cache-Control': 'public, max-age=300' });
});

