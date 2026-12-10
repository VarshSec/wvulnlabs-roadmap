/**
 * Review scheduling tests.
 *
 * The schedule is +3 / +7 / +14 / +30 days, and it must be idempotent:
 * scheduling twice must not create duplicate reviews.
 */

import { describe, expect, it } from 'vitest';
import { dueReviews, REVIEW_STEPS, scheduleReviews, upcomingReviews } from '../../shared/engine/review.js';
import { makeCatalog, makeProgress, solve } from './fixtures.js';

const NOW = new Date('2026-03-10T09:00:00Z');

function ctx() {
  return { catalog: makeCatalog(), progress: makeProgress() };
}

describe('review engine', () => {
  it('uses the documented steps', () => {
    expect(REVIEW_STEPS).toEqual([3, 7, 14, 30]);
  });

  it('schedules four reviews at the documented offsets', () => {
    const c = ctx();
    const made = scheduleReviews(c, 'sqli', NOW);
    expect(made.length).toBe(4);
    expect(made.map((r) => r.due)).toEqual(['2026-03-13', '2026-03-17', '2026-03-24', '2026-04-09']);
  });

  it('gives every review a stable id', () => {
    const c = ctx();
    const made = scheduleReviews(c, 'sqli', NOW);
    expect(made[0]!.id).toBe('rv_sqli_2026-03-13');
  });

  it('is idempotent — scheduling twice creates no duplicates', () => {
    const c = ctx();
    const first = scheduleReviews(c, 'sqli', NOW);
    c.progress.reviews.push(...first);
    const second = scheduleReviews(c, 'sqli', NOW);
    expect(second.length).toBe(0);
  });

  it('picks the knowledge check for the first step', () => {
    const c = ctx();
    const made = scheduleReviews(c, 'sqli', NOW);
    expect(made[0]!.type).toBe('knowledge_check');
  });

  it('picks a blind lab when one is unsolved', () => {
    const c = ctx();
    const made = scheduleReviews(c, 'sqli', NOW);
    expect(made[1]!.type).toBe('blind_lab');
    expect(made[1]!.labId).toBe('b1');
  });

  it('falls back to a mini challenge when every blind lab is solved', () => {
    const c = ctx();
    solve(c.progress, 'b1');
    const made = scheduleReviews(c, 'sqli', NOW);
    expect(made[1]!.type).toBe('mini_challenge');
  });

  it('lists overdue reviews as due', () => {
    const c = ctx();
    c.progress.reviews.push({
      id: 'rv_old',
      vk: 'sqli',
      due: '2020-01-01',
      type: 'knowledge_check',
      labId: null,
      status: 'scheduled',
      createdAt: 1,
      completedAt: null,
    });
    expect(dueReviews(c, NOW).length).toBe(1);
  });

  it('does not list completed reviews as due', () => {
    const c = ctx();
    c.progress.reviews.push({
      id: 'rv_old',
      vk: 'sqli',
      due: '2020-01-01',
      type: 'knowledge_check',
      labId: null,
      status: 'completed',
      createdAt: 1,
      completedAt: 2,
    });
    expect(dueReviews(c, NOW).length).toBe(0);
  });

  it('lists upcoming reviews within the window', () => {
    const c = ctx();
    c.progress.reviews.push({
      id: 'rv_soon',
      vk: 'sqli',
      due: '2026-03-12',
      type: 'knowledge_check',
      labId: null,
      status: 'scheduled',
      createdAt: 1,
      completedAt: null,
    });
    expect(upcomingReviews(c, 14, NOW).length).toBe(1);
    expect(upcomingReviews(c, 1, NOW).length).toBe(0);
  });
});
