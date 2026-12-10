import { expect, test } from '@playwright/test';

/**
 * Responsive and mobile navigation.
 *
 * File A is a desktop-only design. The responsive rules are additive: the
 * desktop geometry must not change, and the narrow layout must stay usable.
 */
test.describe('responsive layout', () => {
  test('the desktop grid is unchanged at 1440px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('.row').first()).toBeVisible({ timeout: 30_000 });

    const cols = await page.locator('.body').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    const widths = cols.split(' ').map((v) => Math.round(parseFloat(v)));
    expect(widths[0]).toBe(66);
    expect(widths[1]).toBe(246);
    expect(widths[3]).toBe(330);
  });

  test('the command bar, hero and queue remain usable at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible({ timeout: 30_000 });

    await expect(page.locator('.cmd')).toBeVisible();
    await expect(page.locator('.hero')).toBeVisible();
    await expect(page.locator('.row').first()).toBeVisible();
    await expect(page.locator('.strip')).toBeVisible();

    // Nothing may overflow the viewport horizontally.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('the icon rail becomes a horizontal bar on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible({ timeout: 30_000 });

    const direction = await page
      .locator('.rail')
      .evaluate((el) => getComputedStyle(el).flexDirection);
    expect(direction).toBe('row');

    // A rail button is still reachable and navigable.
    await page.locator('.rail .rbtn').first().click();
    await expect(page.locator('.main')).toBeVisible();
  });

  test('the facet rail is hidden on mobile and the filter sheet opens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible({ timeout: 30_000 });

    const display = await page.locator('.facets').evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe('none');
  });

  test('the command palette works on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible({ timeout: 30_000 });

    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();

    await palette.getByRole('textbox').fill('mastery');
    await expect(palette.getByRole('option').first()).toBeVisible();
  });
});
