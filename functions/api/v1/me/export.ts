/**
 * GET /api/v1/me/export — the user's complete data as JSON.
 *
 * The shape is the legacy-compatible one, so an export can be re-imported
 * through POST /api/v1/me/import without conversion.
 */

import { requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { handle, json } from '../../../lib/http.js';
import { buildExport } from './import.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'GET') {
    return json({ error: { code: 'method_not_allowed', message: 'Use GET.' } }, 405);
  }

  const auth = await requireUser(env, request);
  const data = await buildExport(env, auth.user.id);

  const stamp = new Date().toISOString().slice(0, 10);
  return json(
    data,
    200,
    {
      'Content-Disposition': `attachment; filename="solo-web-vuln-os-${stamp}.json"`,
    },
  );
});
