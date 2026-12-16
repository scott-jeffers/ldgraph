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

test.describe('phone data entry', () => {
  test.use(phone);

  test('tap twice to type, the entry bar moves on, long-press opens the cell menu', async ({ page, context }) => {
    const errors = watchErrors(page);
    await openExample(page, 'Body temperature by sex');
    const cell = (r: number, c: number) => page.locator(`.grid td[data-r="${r}"][data-c="${c}"]`);
    await cell(2, 0).tap();
    await expect(page.locator('.cell-edit')).toHaveCount(0);
    await cell(2, 0).tap();
    const input = page.locator('.cell-edit');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('inputmode', 'decimal');
    await input.fill('99.5');
    await page.getByRole('button', { name: 'Next row' }).tap();
    // Still typing, now one row down.
    await expect(page.locator('.cell-edit')).toBeFocused();
    await expect(page.locator('.entry-where')).toContainText('row 4');
    await expect(cell(2, 0)).toHaveText('99.5');
    await page.getByRole('button', { name: 'Done' }).tap();
    await expect(page.locator('.cell-edit')).toHaveCount(0);

    // Long-press: the same menu as right-click, as a sheet.
    const box = (await cell(5, 1).boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Copy' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('phone analyze', () => {
  test.use(phone);

  test('Analyze is two steps and the results open as a sheet', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    await page.locator('.phone-analyze').tap();
    const dialog = page.getByRole('dialog', { name: /Analyze/ });
    await dialog.getByRole('button', { name: 't test', exact: true }).tap();
    // Step two: options, Back, and the Analyze-coloured run button, all on screen.
    await expect(dialog.getByText('Data sets to analyze')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Back' })).toBeInViewport();
    const run = dialog.locator('.analyze-run');
    await expect(run).toBeInViewport();
    await dialog.getByRole('button', { name: 'Back' }).tap();
    await expect(dialog.getByRole('button', { name: 'Next: options' })).toBeInViewport();
    await dialog.getByRole('button', { name: 'Next: options' }).tap();
    await run.tap();
    await expect(page.locator('.results-summary')).toContainText('P = 0.0239');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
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
