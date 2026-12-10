/**
 * Date / formatting helpers.
 *
 * Faithful port of the original application's `todayStr`, `addDays`, `nowHM`,
 * `estStr`, `fmtClock` and `daysUntil`, with one deliberate change: every
 * helper is pure and takes an explicit "now" so the behaviour is testable and
 * deterministic.
 */

/** `YYYY-MM-DD` for a given instant, in the local timezone (as the original). */
export function todayStr(now: Date = new Date()): string {
  return (
    now.getFullYear() +
    '-' +
    String(now.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(now.getDate()).padStart(2, '0')
  );
}

/** Add whole days to an ISO `YYYY-MM-DD` string and return an ISO date. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

/** `HH:MM` in local time. */
export function nowHM(now: Date = new Date()): string {
  return String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
}

/** Whole days between today and an ISO date (negative = overdue). */
export function daysUntil(due: string, now: Date = new Date()): number {
  const a = new Date(todayStr(now) + 'T00:00:00').getTime();
  const b = new Date(due + 'T00:00:00').getTime();
  return Math.round((b - a) / 86400000);
}

/** `1h 20m` / `45m` style duration from a minute count. */
export function estStr(m?: number): string {
  const minutes = m || 30;
  const h = Math.floor(minutes / 60);
  const mm = minutes % 60;
  if (h > 0) return h + 'h' + (mm ? ' ' + mm + 'm' : '');
  return mm + 'm';
}

/** `MM:SS` clock for a second count. */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}

/** `HH:MM:SS` clock for a second count (used by the session panel). */
export function fmtClockFull(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return p(h) + ':' + p(m) + ':' + p(r);
}

/** Capitalise the first character. */
export function ucfirst(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
