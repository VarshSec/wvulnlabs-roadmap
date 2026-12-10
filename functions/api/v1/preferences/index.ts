/**
 * GET   /api/v1/preferences — the user's preferences.
 * PATCH /api/v1/preferences — update them.
 */

import { requireCsrf, requireUser } from '../../../lib/auth.js';
import type { Env } from '../../../lib/db.js';
import { assertSameOrigin, error, handle, json, readJson } from '../../../lib/http.js';
import { queryOne } from '../../../lib/db.js';
import { updatePreferences } from '../../../lib/repositories/progress.js';
import { preferencesSchema } from '../../../../shared/validation/schemas.js';

export const onRequest = handle(async (request: Request, env: Env) => {
  const auth = await requireUser(env, request);

  if (request.method === 'GET') {
    const row = await queryOne<Record<string, unknown>>(
      env,
      'SELECT * FROM user_preferences WHERE user_id = ? LIMIT 1',
      [auth.user.id],
    );
    return json({
      preferences: {
        goals: parseArray(row?.goals_json),
        hiddenGems: Number(row?.hidden_gems ?? 0) === 1,
        dailyGoalMinutes: Number(row?.daily_goal_minutes ?? 30),
        autoStartTimer: Number(row?.auto_start_timer ?? 1) === 1,
        showHints: Number(row?.show_hints ?? 0) === 1,
        lastPlatform: (row?.last_platform as string | null) ?? null,
        defaultPracticeMode: (row?.default_practice_mode as string | null) ?? 'intermediate',
      },
    });
  }

  if (request.method === 'PATCH') {
    assertSameOrigin(request);
    await requireCsrf(env, request, auth);

    const body = await readJson<unknown>(request, env);
    const parsed = preferencesSchema.safeParse(body);
    if (!parsed.success) {
      return error(
        'validation_failed',
        'Check the submitted values.',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    // A goal must reference a real vulnerability.
    if (parsed.data.goals) {
      for (const vk of parsed.data.goals) {
        const v = await env.DB.prepare('SELECT id FROM vulnerabilities WHERE id = ? LIMIT 1')
          .bind(vk)
          .first<{ id: string }>();
        if (!v) return error('validation_failed', `Unknown vulnerability: ${vk}`);
      }
    }

    await updatePreferences(env, auth.user.id, parsed.data);
    return json({ ok: true });
  }

  return error('method_not_allowed', 'Use GET or PATCH.');
});

function parseArray(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
