/**
 * GET /api/v1/labs/:id — one catalogue record with its source metadata.
 *
 * Blind-lab records have their vulnerability metadata stripped until the
 * caller explicitly reveals it, so the blind-mode contract holds even if the
 * client is modified.
 */

import { requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { handle, json, error } from '../../../lib/http.js';
import { getLab } from '../../../lib/repositories/catalog.js';
import { getProgressSnapshot } from '../../../lib/repositories/progress.js';

export const onRequest = handle(async (request: Request, env: Env, ctx) => {
  if (request.method !== 'GET') return error('method_not_allowed', 'Use GET.');

  const id = ctx.params?.id ?? '';
  if (!id) return error('validation_failed', 'A lab id is required.');

  const lab = await getLab(env, id);
  if (!lab) return error('not_found', 'No such lab.');

  // A blind lab hides its class until the user reveals it.
  const isBlind = lab.labType === 'blind';
  if (isBlind) {
    const session = await requireUser(env, request);
    const progress = await getProgressSnapshot(env, session.user.id);
    const revealed = progress.labs[id]?.blindRevealed === true;
    if (!revealed) {
      return json({
        lab: {
          id: lab.id,
          title: 'Unidentified target',
          url: lab.url,
          blindBrief:
            lab.blindBrief ??
            'You are given this target with no description of the flaw. Determine what is wrong, exploit it, and prove the impact.',
          resourceType: lab.resourceType,
          individualChallenge: lab.individualChallenge,
          estimatedMinutes: lab.estimatedMinutes,
          platformUrl: lab.platformUrl,
          revealed: false,
        },
      });
    }
  }

  return json({ lab, revealed: true });
});
