import { expect, test, type Page } from '@playwright/test';

/**
 * The end-to-end learning flow against a live API.
 *
 * These tests need the API and a seeded database. They are skipped unless
 * `WVLABOS_E2E_API` is set, so the default suite stays runnable without a
 * Cloudflare deployment.
 *
 *   npm run cf:dev                       # terminal 1 — the API on :8788
 *   WVLABOS_API_TARGET=http://127.0.0.1:8788 npm run dev   # terminal 2
 *   WVLABOS_E2E_API=http://127.0.0.1:8788 npx playwright test
 */
const API = process.env.WVLABOS_E2E_API;

test.describe('authenticated flow', () => {
  test.skip(!API, 'WVLABOS_E2E_API is not set — the live API is not running');

  /** Register a fresh account and wait for the workbench to load. */
  async function register(page: Page, email: string) {
    await page.goto('/login');
    await page.getByRole('button', { name: /create one/i }).click();
    await page.getByLabel('EMAIL').fill(email);
    await page.getByLabel('PASSWORD').fill('longenough1');
    await page.getByRole('button', { name: /create account/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 20_000 });
    await expect(page.locator('.cmd')).toBeVisible({ timeout: 20_000 });
  }

  test('a new user can register and sees their own empty progress', async ({ page }) => {
    await register(page, `e2e-${Date.now()}@example.com`);

    // Signed in, and the statistics are real zeros — never placeholders.
    await expect(page.locator('.strip')).toContainText('progress saved to database');
    await expect(page.locator('.kst').first()).toContainText('0');

    // The catalogue counts are real, not invented.
    const strip = await page.locator('.strip').textContent();
    expect(strip).toMatch(/\d+ practice targets/);
    expect(strip).not.toMatch(/520 practice targets/);
  });

  test('the progress survives a reload', async ({ page }) => {
    await register(page, `e2e-reload-${Date.now()}@example.com`);
    await page.reload();
    await expect(page.locator('.strip')).toContainText('progress saved to database');
    await expect(page.locator('.kst').first()).toContainText('0');
  });

  test('the catalogue comes from the API, not the development fallback', async ({ page }) => {
    await register(page, `e2e-catalogue-${Date.now()}@example.com`);
    const strip = await page.locator('.strip').textContent();
    // 712 records — the real catalogue.
    expect(strip).toContain('712 practice targets');
    expect(strip).toContain('642 individual labs');
  });

  test('a second user cannot see the first user data', async ({ page, browser }) => {
    const first = `e2e-first-${Date.now()}@example.com`;
    await register(page, first);

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await register(otherPage, `e2e-second-${Date.now()}@example.com`);

    const body = await otherPage.locator('body').textContent();
    expect(body).not.toContain(first);
    await other.close();
  });
});
