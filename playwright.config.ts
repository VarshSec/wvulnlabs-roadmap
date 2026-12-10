import { defineConfig, devices } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Resolve a Chromium executable.
 *
 * Playwright downloads a pinned browser revision, but the pinned download is
 * not always reachable in every environment. When the pinned revision is
 * missing we fall back to the newest Chromium build that *is* present, so the
 * end-to-end suite still runs against a real browser.
 */
function resolveChromium(): string | undefined {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.USERPROFILE ?? '', 'AppData', 'Local', 'ms-playwright');
  if (!existsSync(cache)) return undefined;

  const candidates = readdirSync(cache)
    .filter((name) => name.startsWith('chromium-'))
    .sort()
    .reverse();

  for (const name of candidates) {
    const exe = join(cache, name, 'chrome-win64', 'chrome.exe');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const executablePath = resolveChromium();

/**
 * Playwright configuration.
 *
 * The end-to-end suite runs against the Vite dev server, which serves the
 * built application with the static catalogue fallback. API-backed tests are
 * skipped automatically when `WVLABOS_API_URL` is not set (the API is created
 * in Phase C/D).
 */
const PORT = Number(process.env.E2E_PORT ?? 5173);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testMatch: /responsive|mobile/i,
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx vite --port ${PORT} --host 127.0.0.1 --strictPort`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
