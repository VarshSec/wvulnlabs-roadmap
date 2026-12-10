/**
 * Date handling tests.
 *
 * The original application used local-time ISO dates for the review
 * schedule and epoch milliseconds for timestamps. These tests pin that
 * behaviour, including the leap-year and month-boundary cases.
 */

import { describe, expect, it } from 'vitest';
import { addDays, daysUntil, estStr, fmtClock, fmtClockFull, todayStr, ucfirst } from '../../shared/engine/date.js';

describe('date helpers', () => {
  it('formats today as YYYY-MM-DD', () => {
    expect(todayStr(new Date(2026, 2, 10))).toBe('2026-03-10');
    expect(todayStr(new Date(2026, 11, 1))).toBe('2026-12-01');
  });

  it('pads single-digit months and days', () => {
    expect(todayStr(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('adds days across a month boundary', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
  });

  it('adds days across a year boundary', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('handles a leap day', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
  });

  it('handles a non-leap year', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('subtracts days', () => {
    expect(addDays('2026-03-10', -3)).toBe('2026-03-07');
  });

  it('computes the days until a due date', () => {
    const now = new Date(2026, 2, 10);
    expect(daysUntil('2026-03-13', now)).toBe(3);
    expect(daysUntil('2026-03-10', now)).toBe(0);
    expect(daysUntil('2026-03-07', now)).toBe(-3);
  });

  it('formats a duration', () => {
    expect(estStr(45)).toBe('45m');
    expect(estStr(60)).toBe('1h');
    expect(estStr(80)).toBe('1h 20m');
    expect(estStr(undefined)).toBe('30m');
  });

  it('formats a clock', () => {
    expect(fmtClock(0)).toBe('00:00');
    expect(fmtClock(65)).toBe('01:05');
    expect(fmtClock(-5)).toBe('00:00');
  });

  it('formats a full clock', () => {
    expect(fmtClockFull(0)).toBe('00:00:00');
    expect(fmtClockFull(3725)).toBe('01:02:05');
  });

  it('capitalises the first character', () => {
    expect(ucfirst('weakest area')).toBe('Weakest area');
    expect(ucfirst('')).toBe('');
  });
});
