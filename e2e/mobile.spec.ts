import { expect, test } from '@playwright/test';
import { openExample, watchErrors } from './helpers';

// A phone (iPhone 13 size) and a tablet in portrait (iPad mini size), both with touch.
const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
const tablet = { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true };

test.describe('phone', () => {
  test.use(phone);

  test('the start screen fits the width', async ({ page }) => {
    await page.goto('/app/');
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('the start screen puts the open project first and folds the settings away', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    await page.locator('.phone-bar .brand-logo').tap();
    const resume = page.locator('.resume');
    await expect(resume).toBeInViewport();
    // The whole Continue card shows, above recent projects, new project and examples.
    const top = async (sel: string) => (await page.locator(sel).boundingBox())!.y;
    const r = await resume.boundingBox();
    expect(r!.height).toBeGreaterThan(90);
    expect(await top('.welcome-recent')).toBeGreaterThan(r!.y + r!.height);
    expect(await top('.welcome-kinds')).toBeGreaterThan(await top('.welcome-recent'));
    expect(await top('.welcome-examples')).toBeGreaterThan(await top('.welcome-kinds'));
    expect(await top('.welcome-settings')).toBeGreaterThan(await top('.welcome-examples'));
    // Storage and language stay folded until asked for.
    await expect(page.locator('.welcome-settings .storage-note')).toBeHidden();
    await page.locator('.welcome-settings summary').tap();
    await expect(page.locator('.welcome-settings .storage-note')).toBeVisible();
    await resume.getByRole('button').tap();
    await expect(page.locator('.phone-bar')).toBeVisible();
  });

  test('a data table header fits name, kind and Change type without clipping', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
    const title = await box('.sheet-title');
    const name = await box('.sheet-name');
    const kind = await box('.sheet-kind');
    const change = await box('.sheet-kind-change');
    // Kind and link share the line under the name, inside the title box.
    expect(kind.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    expect(Math.abs(change.y + change.height / 2 - (kind.y + kind.height / 2))).toBeLessThan(2);
    expect(change.x).toBeGreaterThanOrEqual(kind.x + kind.width);
    expect(kind.y + kind.height).toBeLessThanOrEqual(title.y + title.height + 0.5);
    expect(change.x + change.width).toBeLessThanOrEqual(title.x + title.width + 0.5);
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
    const menu = page.getByRole('menu', { name: /data$/ });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Copy', exact: true })).toBeVisible();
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

test.describe('phone graphs', () => {
  test.use(phone);

  test('Format is a sheet over the canvas, and two fingers zoom the graph, not the page', async ({ page, context }) => {
    await openExample(page, 'Body temperature by sex');
    await page.getByRole('navigation', { name: 'Project' }).getByRole('button', { name: /Graphs/ }).tap();
    await page.locator('.pn-item').first().tap();
    const sheet = page.locator('.format[data-sheet]');
    await expect(sheet).toHaveAttribute('data-sheet', 'min');
    await page.locator('.fmt-grab').tap();
    await expect(sheet).toHaveAttribute('data-sheet', 'peek');
    await page.locator('.fmt-grab').tap();
    await expect(sheet).toHaveAttribute('data-sheet', 'full');
    await page.locator('.fmt-grab').tap();
    await expect(sheet).toHaveAttribute('data-sheet', 'min');

    // Let the sheet's slide and the first fit settle before measuring.
    await page.waitForTimeout(500);
    const desk = (await page.locator('.desk').boundingBox())!;
    const before = await page.locator('.zoom-pct').textContent();
    const cdp = await context.newCDPSession(page);
    const cx = desk.x + desk.width / 2;
    const cy = desk.y + desk.height / 3;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 30, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 30 - i * 12, y: cy, id: 1 }, { x: cx + 30 + i * 12, y: cy, id: 2 }] });
      await page.waitForTimeout(30);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('.zoom-pct')).not.toHaveText(before!);
    expect(parseInt((await page.locator('.zoom-pct').textContent())!)).toBeGreaterThan(parseInt(before!));
    expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  });
});

test.describe('tablet portrait', () => {
  test.use(tablet);

  test('the navigator folds into a rail that opens as a drawer', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    const rail = page.getByRole('navigation', { name: 'Project' });
    await expect(rail).toBeVisible();
    await rail.getByRole('button', { name: /Graphs/ }).tap();
    const drawer = page.locator('.rail-drawer');
    await expect(drawer).toBeVisible();
    await drawer.locator('.nav-item').filter({ hasText: 'Body temperature by sex' }).last().click();
    await expect(drawer).toHaveCount(0);
    await expect(page.locator('.sheet-kind')).toContainText('Graph of');
    // Format sits beside the canvas.
    const f = (await page.locator('.format').boundingBox())!;
    const c = (await page.locator('.canvas-wrap').boundingBox())!;
    expect(f.x).toBeGreaterThanOrEqual(c.x + c.width - 1);
  });

  test('Analyze stays in the toolbar', async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    await expect(page.locator('.toolbar .tb.analyze')).toBeInViewport({ ratio: 1 });
  });
});
