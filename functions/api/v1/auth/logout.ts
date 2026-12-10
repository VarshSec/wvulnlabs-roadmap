/**
 * POST /api/v1/auth/logout — revoke the current session.
 */

import { clearCookies, getSessionUser, readCookie, revokeSession } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db';
import { handle, json } from '../../../lib/http.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  if (request.method !== 'POST') {
    return json({ error: { code: 'method_not_allowed', message: 'Use POST.' } }, 405);
  }

  const token = readCookie(request, 'wv_session');
  if (token) await revokeSession(env, token);

  // Also make sure any other session for this user stays intact — logging out
  // is per-device, not global.
  void getSessionUser;

  return json({ ok: true }, 200, { 'Set-Cookie': clearCookies() });
});
