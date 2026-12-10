/**
 * GET /api/v1/labs — search and filter the catalogue.
 *
 * Public. All filters operate on real catalogue records.
 */

import type { Env } from '../../../lib/db.js';
import { handle, json, error } from '../../../lib/http.js';
import { searchLabs } from '../../../lib/repositories/catalog.js';
import { labQuerySchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return error('method_not_allowed', 'Use GET.');
  }

  const url = new URL(request.url);
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = labQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return error(
      'validation_failed',
      'Check the query parameters.',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const { labs, total } = await searchLabs(env, parsed.data);
  return json({
    labs,
    total,
    limit: parsed.data.limit ?? 50,
    offset: parsed.data.offset ?? 0,
  });
});
