import { expect, test } from '@playwright/test';
import { openExample, watchErrors } from './helpers';

// A phone (iPhone 13 size) and a tablet in portrait (iPad mini size), both with touch.
const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
const tablet = { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true };

test.describe('phone', () => {
  test.use(phone);

  test('the start screen fits the width', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('app bar, Analyze, navigator bar and More menu work by touch', async ({ page }) => {
    const errors = watchErrors(page);
    await openExample(page, 'Body temperature by sex');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    // The frame: app bar on top, navigator bar at the bottom, the desktop navigator gone.
    await expect(page.locator('.phone-bar')).toBeVisible();
    await expect(page.locator('.navigator')).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Project' });
    const box = await nav.boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(650);

    // Analyze is on screen beside the sheet name.
    const analyze = page.locator('.phone-analyze');
    await expect(analyze).toBeInViewport();

    // Graphs list: open it and go to the graph.
    await nav.getByRole('button', { name: /Graphs/ }).tap();
    const panel = page.locator('.pn-panel');
    await expect(panel).toBeVisible();
    await panel.locator('.pn-item').first().tap();
    await expect(panel).toHaveCount(0);
    await expect(page.locator('.sheet-kind')).toContainText('Graph of');
    await expect(nav.getByRole('button', { name: /Graphs/ })).toHaveClass(/on/);

    // The frame doesn't move between sheets.
    const barBefore = await page.locator('.phone-bar').boundingBox();
    await page.locator('.family-tab').first().tap();
    expect(await page.locator('.phone-bar').boundingBox()).toEqual(barBefore);

    // More holds the toolbar's commands, as a sheet from the bottom.
    await page.getByRole('button', { name: 'More' }).tap();
    const menu = page.getByRole('menu', { name: 'More' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'New table' })).toBeVisible();
    const m = await menu.boundingBox();
    expect(Math.round(m!.x)).toBe(0);
    await page.keyboard.press('Escape');

    await analyze.tap();
    await expect(page.getByRole('dialog', { name: /Analyze/ })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('tablet portrait', () => {
  test.use(tablet);

  test('Analyze stays in the toolbar', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    await expect(page.locator('.toolbar .tb.analyze')).toBeInViewport({ ratio: 1 });
  });
});
