/**
 * Capture the documentation screenshots from a running app.
 *
 * Requirements:
 *   - the API is running (`npm run cf:dev`) with a seeded local database;
 *   - the web app is running (`npm run dev`, default http://127.0.0.1:5173).
 *
 * Usage:
 *   npm run screenshots
 *   BASE_URL=http://127.0.0.1:5173 npm run screenshots
 *
 * The script registers a throwaway local account, so screenshots show a real
 * signed-in workbench instead of an empty shell.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { launchOptions } from './lib/chromium.mjs';

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const OUT_DIR = 'screenshots';
const EMAIL = process.env.SHOT_EMAIL ?? `shots-${Date.now()}@example.com`;
const PASSWORD = process.env.SHOT_PASSWORD ?? 'local-screenshot-pass';

mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await context.newPage();

const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

console.log(`Opening ${BASE_URL}`);
await page.goto(BASE_URL, { waitUntil: 'networkidle' });

const createAccount = page.getByRole('button', { name: /create one/i });
if (await createAccount.count()) {
  await createAccount.first().click();
  await page.getByLabel(/email/i).fill(EMAIL);
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await page.waitForLoadState('networkidle');
}

await page.waitForTimeout(1500);

async function shot(path, file) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT_DIR}/${file}`, fullPage: false });
  console.log(`wrote ${OUT_DIR}/${file}`);
}

await shot('/', 'workbench.png');
await shot('/search', 'search.png');

await browser.close();

if (errors.length) {
  console.warn(`\n${errors.length} console message(s) during capture:`);
  for (const error of errors.slice(0, 10)) console.warn(` - ${error}`);
  process.exitCode = 1;
} else {
  console.log('\nNo console errors during capture.');
}
