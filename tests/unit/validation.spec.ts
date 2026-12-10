/**
 * Input validation tests.
 *
 * The URL allow-list is a security boundary: it must reject every dangerous
 * scheme, and it must never be the only thing standing between a stored
 * value and the DOM.
 */

import { describe, expect, it } from 'vitest';
import { isEmbeddableHost, safeExternalUrl } from '../../shared/validation/url.js';
import {
  attemptSchema,
  bookmarkSchema,
  completeSessionSchema,
  importSchema,
  loginSchema,
  preferencesSchema,
  registerSchema,
  startSessionSchema,
  writeupSchema,
} from '../../shared/validation/schemas.js';

describe('external URL allow-list', () => {
  it('accepts http and https URLs', () => {
    expect(safeExternalUrl('https://portswigger.net/web-security')).toBe(
      'https://portswigger.net/web-security',
    );
    expect(safeExternalUrl('http://example.com/x')).toBe('http://example.com/x');
  });

  it('upgrades a scheme-less host to https', () => {
    expect(safeExternalUrl('portswigger.net/web-security')).toBe(
      'https://portswigger.net/web-security',
    );
  });

  it('rejects every dangerous scheme', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'blob:https://example.com/uuid',
      'vbscript:msgbox(1)',
      'about:blank',
      'chrome://settings',
    ]) {
      expect(safeExternalUrl(url), url).toBeNull();
    }
  });

  it('rejects non-strings and empty values', () => {
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
    expect(safeExternalUrl(42)).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl('   ')).toBeNull();
  });

  it('rejects a scheme-less value that is not host-like', () => {
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl('/relative/path')).toBeNull();
  });

  it('rejects embedded credentials', () => {
    expect(safeExternalUrl('https://user:pass@example.com/')).toBeNull();
  });

  it('rejects an over-long URL', () => {
    expect(safeExternalUrl('https://example.com/' + 'x'.repeat(2000))).toBeNull();
  });

  it('allows the embeddable hosts and rejects the rest', () => {
    expect(isEmbeddableHost('https://portswigger.net/web-security')).toBe(true);
    expect(isEmbeddableHost('https://owasp.org/www-project-webgoat/')).toBe(true);
    expect(isEmbeddableHost('https://evil.example.com/')).toBe(false);
    expect(isEmbeddableHost('https://portswigger.net.evil.com/')).toBe(false);
  });
});

describe('request schemas', () => {
  it('validates registration credentials', () => {
    expect(registerSchema.safeParse({ email: 'a@b.co', password: 'longenough1' }).success).toBe(true);
    expect(registerSchema.safeParse({ email: 'nope', password: 'longenough1' }).success).toBe(false);
    expect(registerSchema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(false);
  });

  it('validates sign-in credentials', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.co' }).success).toBe(false);
  });

  it('validates a session start', () => {
    expect(startSessionSchema.safeParse({ labId: 'sqli-2' }).success).toBe(true);
    expect(startSessionSchema.safeParse({ labId: '' }).success).toBe(false);
    expect(startSessionSchema.safeParse({ labId: 'x', practiceMode: 'nonsense' }).success).toBe(false);
  });

  it('validates a completion payload', () => {
    expect(
      completeSessionSchema.safeParse({
        reflection: { found: true, why: 'because' },
        notes: { observations: 'x'.repeat(10) },
      }).success,
    ).toBe(true);
    expect(completeSessionSchema.safeParse({ reflection: { found: 'yes' } }).success).toBe(false);
  });

  it('bounds an attempt id and a score', () => {
    expect(attemptSchema.safeParse({ clientAttemptId: 'short' }).success).toBe(false);
    expect(attemptSchema.safeParse({ clientAttemptId: 'client-attempt-1', score: 101 }).success).toBe(false);
    expect(attemptSchema.safeParse({ clientAttemptId: 'client-attempt-1', score: 100 }).success).toBe(true);
  });

  it('bounds the note fields', () => {
    expect(
      completeSessionSchema.safeParse({ notes: { observations: 'x'.repeat(20001) } }).success,
    ).toBe(false);
  });

  it('validates a writeup', () => {
    expect(writeupSchema.safeParse({ title: 'A writeup' }).success).toBe(true);
    expect(writeupSchema.safeParse({ title: '' }).success).toBe(false);
  });

  it('validates a bookmark', () => {
    expect(bookmarkSchema.safeParse({ url: 'https://x.dev', title: 'x' }).success).toBe(true);
    expect(bookmarkSchema.safeParse({ url: '', title: 'x' }).success).toBe(false);
  });

  it('validates the preferences payload', () => {
    expect(preferencesSchema.safeParse({ goals: ['sqli'], dailyGoalMinutes: 30 }).success).toBe(true);
    expect(preferencesSchema.safeParse({ dailyGoalMinutes: -1 }).success).toBe(false);
    expect(preferencesSchema.safeParse({ goals: 'sqli' }).success).toBe(false);
  });

  it('defaults the import mode and requires an explicit confirmation flag', () => {
    const parsed = importSchema.safeParse({ payload: { labs: {} } });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.mode).toBe('merge');
      expect(parsed.data.confirm).toBe(false);
    }
    expect(importSchema.safeParse({ payload: {}, mode: 'nonsense' }).success).toBe(false);
  });
});
