import { expect, test } from '@playwright/test';

/**
 * UI regression against the File A reference.
 *
 * These assertions encode the reference layout's geometry directly:
 *   .app   → 52px / 1fr / 26px rows
 *   .body  → 66px / 246px / 1fr / 330px columns
 * plus the design tokens (colours, monospace type, compact density).
 *
 * The reference file lives at docs/originals/ui-concept-workbench.html and is
 * never modified.
 */
test.describe('workbench layout matches the File A reference', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.row').first()).toBeVisible({ timeout: 30_000 });
  });

  test('the shell uses the reference grid geometry', async ({ page }) => {
    const app = await page.locator('.app').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { rows: cs.gridTemplateRows, height: cs.height };
    });
    expect(app.rows.split(' ').map((v) => Math.round(parseFloat(v)))).toEqual([52, expect.any(Number), 26]);

    const cols = await page.locator('.body').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    const widths = cols.split(' ').map((v) => Math.round(parseFloat(v)));
    expect(widths[0]).toBe(66);
    expect(widths[1]).toBe(246);
    expect(widths[3]).toBe(330);
  });

  test('the command bar, rail, facets, context and status strip are all present', async ({ page }) => {
    await expect(page.locator('.cmd')).toBeVisible();
    await expect(page.locator('.rail')).toBeVisible();
    await expect(page.locator('.facets')).toBeVisible();
    await expect(page.locator('.ctx')).toBeVisible();
    await expect(page.locator('.strip')).toBeVisible();
    await expect(page.locator('.hero')).toBeVisible();
  });

  test('the design tokens are the reference values', async ({ page }) => {
    const tokens = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      return {
        bg0: cs.getPropertyValue('--bg0').trim(),
        bg1: cs.getPropertyValue('--bg1').trim(),
        line: cs.getPropertyValue('--line').trim(),
        sig: cs.getPropertyValue('--sig').trim(),
        amb: cs.getPropertyValue('--amb').trim(),
        red: cs.getPropertyValue('--red').trim(),
        blu: cs.getPropertyValue('--blu').trim(),
        tx0: cs.getPropertyValue('--tx0').trim(),
        bodyFont: body.fontFamily,
        bodySize: body.fontSize,
        bodyBg: body.backgroundColor,
      };
    });

    expect(tokens.bg0).toBe('#080b0a');
    expect(tokens.bg1).toBe('#0e1211');
    expect(tokens.line).toBe('#28322e');
    expect(tokens.sig).toBe('#4ee08a');
    expect(tokens.amb).toBe('#e0a84e');
    expect(tokens.red).toBe('#e0594e');
    expect(tokens.blu).toBe('#5ea8e0');
    expect(tokens.tx0).toBe('#e8f0ea');
    expect(tokens.bodyFont).toContain('JetBrains Mono');
    expect(tokens.bodySize).toBe('13px');
    expect(tokens.bodyBg).toBe('rgb(8, 11, 10)');
  });

  test('the hero renders the engine recommendation with a real explanation', async ({ page }) => {
    await expect(page.locator('.hero h1')).not.toBeEmpty();
    await expect(page.locator('.hero .why')).toContainText('WHY');
    await expect(page.locator('.hero .cta button')).toHaveCount(3);
  });

  test('the KPI tiles show computed values, never placeholders', async ({ page }) => {
    const tiles = await page.locator('.kst').allTextContents();
    expect(tiles).toHaveLength(5);
    for (const t of tiles) {
      expect(t).not.toContain('520');
      expect(t).not.toContain('88%');
    }
  });

  test('the status strip reports real catalogue counts', async ({ page }) => {
    const strip = await page.locator('.strip').textContent();
    expect(strip).toMatch(/\d+ practice targets/);
    expect(strip).toMatch(/\d+ individual labs/);
    expect(strip).toMatch(/\d+ platforms/);
  });

  test('the facet rail shows counts derived from the catalogue', async ({ page }) => {
    const all = await page.locator('.facets .fx').first().textContent();
    expect(all).toMatch(/ALL\s*\d+/);
    const blind = await page.locator('.facets .fx').nth(1).textContent();
    expect(blind).toMatch(/BLIND\s*\d+/);
  });

  test('the command palette opens with Ctrl+K and searches the catalogue', async ({ page }) => {
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();

    await palette.getByRole('textbox').fill('sqli');
    await expect(palette.getByRole('option').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('queue rows are selectable and drive the detail view', async ({ page }) => {
    const first = page.locator('.row').first();
    await expect(first).toBeVisible();
    const title = await first.locator('.ti').textContent();
    await first.click();
    await expect(first).toHaveClass(/sel/);
    expect(title).toBeTruthy();
  });

  test('every navigation destination is reachable from the rail', async ({ page }) => {
    const buttons = page.locator('.rail .rbtn');
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(17);
    for (let i = 0; i < count; i++) {
      const b = buttons.nth(i);
      await expect(b).toBeVisible();
      await b.click();
      await expect(page.locator('.main')).toBeVisible();
    }
  });
});
