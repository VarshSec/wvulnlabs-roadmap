/**
 * Resolve a Chromium executable for the maintenance scripts.
 *
 * Playwright pins a browser revision. When that exact revision is not
 * installed, use the newest Chromium that is present, so documentation tooling
 * does not fail only because a download was skipped.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function resolveChromium() {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.USERPROFILE ?? '', 'AppData', 'Local', 'ms-playwright');
  if (!existsSync(cache)) return undefined;

  const candidates = readdirSync(cache)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort()
    .reverse();

  for (const name of candidates) {
    const exe = join(cache, name, 'chrome-win64', 'chrome.exe');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

export function launchOptions() {
  const executablePath = resolveChromium();
  return executablePath ? { executablePath } : {};
}
