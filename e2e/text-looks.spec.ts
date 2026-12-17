import { expect, test } from '@playwright/test';
import { formatTab, openExample, watchErrors } from './helpers';

test('right-click text for bold, italic and color; Format panel styles each kind of text', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const yTitle = () => svg.locator('text[data-el="axis-x"]').first();

  await yTitle().click({ button: 'right', force: true });
  const bar = page.getByRole('toolbar', { name: 'Quick format' });
  await expect(bar).toBeVisible();
  await bar.getByRole('group', { name: 'Style' }).getByRole('button', { name: 'Italic' }).click();
  await expect.poll(() => yTitle().getAttribute('font-style')).toBe('italic');
  await bar.getByRole('group', { name: 'Text color' }).getByRole('button').nth(2).click();
  await expect.poll(() => yTitle().getAttribute('fill')).toMatch(/^#[0-9a-f]{6}$/i);
  await page.screenshot({ path: 'test-results/text-look-bar.png' });
  await page.keyboard.press('Escape');

  await formatTab(page, 'Graph');
  const looks = page.getByRole('group', { name: 'Look of each kind of text' });
  await looks.scrollIntoViewIfNeeded();
  await looks.getByRole('button', { name: 'Bold Tick labels' }).click();
  await expect(svg.locator('[data-el="axis-y"]').first()).toHaveAttribute('font-weight', '700');
  await expect(looks.getByRole('button', { name: 'Italic X axis title' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/text-look-panel.png' });
  expect(errors).toEqual([]);
});

test('axis look: gridlines, frame and ticks from the Format panel and the axis menu', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  await formatTab(page, 'Graph');
  const box = page.locator('[data-section="axis-look"]');
  await box.scrollIntoViewIfNeeded();
  await box.getByRole('checkbox', { name: 'Gridlines across the plot' }).check();
  await expect(svg.locator('[data-grid="y"]').first()).toBeAttached();
  await box.getByRole('radio', { name: 'In' }).click();
  await box.getByRole('combobox', { name: 'Axis thickness' }).selectOption('2');
  await page.screenshot({ path: 'test-results/axis-look-panel.png' });

  await svg.locator('[data-el="axis-y"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: 'Axis look' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Frame round the plot' }).click();
  await expect(svg.locator('[data-frame]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a data set gets its own marker size and fill, and its fitted curve its own thickness', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();

  await svg.locator('[data-el="point"][data-i="0"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Fill/ }).click();
  await page.getByRole('menu', { name: 'Fill' }).getByRole('menuitemradio', { name: '50%' }).click();
  await expect(svg.locator('[data-el="point"][data-i="0"]').first()).toHaveAttribute('fill-opacity', '0.5');

  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + box.width - 30, box.y + 30, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Fit a curve/ }).hover();
  await page.getByRole('menuitemradio', { name: /^One phase decay/ }).click();
  const curve = svg.locator('[data-el="curve"][data-i="0"] polyline').nth(1);
  await expect(curve).toHaveAttribute('stroke-width', '1.5');

  // The curves' wide hit lines sit over the points, so open the data set's menu from its legend entry.
  await svg.locator('[data-el="legend-item"][data-i="0"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Curve thickness/ }).click();
  await page.getByRole('menu', { name: 'Curve thickness' }).getByRole('menuitemradio', { name: '3 pt' }).click();
  await expect(curve).toHaveAttribute('stroke-width', '4');
  await page.screenshot({ path: 'test-results/series-look.png' });
  expect(errors).toEqual([]);
});

test('one point gets its own color and a label from its menu', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const point = svg.locator('[data-el="point"][data-i="1"]').last();
  const v = await point.getAttribute('data-v');
  await point.click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Point label/ }).click();
  await page.getByRole('menu', { name: 'Point label' }).getByRole('menuitemradio', { name: /^Its value/ }).click();
  await expect(svg.locator('[data-el="point-label"]')).toHaveCount(1);
  await svg.locator(`[data-el="point"][data-i="1"][data-v="${v}"]`).click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Point color/ }).click();
  await page.getByRole('menu', { name: 'Point color' }).getByRole('menuitemradio').nth(1).click();
  const fills = await svg.locator('[data-el="point"][data-i="1"]').evaluateAll((els) => els.map((e) => e.getAttribute('fill')));
  expect(new Set(fills).size).toBe(2);
  await page.screenshot({ path: 'test-results/point-look.png' });
  expect(errors).toEqual([]);
});

test('legend box and columns, and error bars above only for one data set', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const legend = svg.locator('[data-el="legend"]').first();
  await legend.click({ button: 'right', force: true });
  await page.getByRole('menuitemcheckbox', { name: 'Box round the legend' }).click();
  await expect(svg.locator('[data-legend-frame]')).toHaveCount(1);

  await svg.locator('[data-el="legend-item"][data-i="0"]').click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Error bar direction/ }).click();
  await page.getByRole('menu', { name: 'Error bar direction' }).getByRole('menuitemradio', { name: 'Above only' }).click();
  await formatTab(page, 'Graph');
  await page.locator('[data-field="legend-columns"]').selectOption('2');
  const xs = await svg.locator('[data-el="legend-item"]').evaluateAll((els) => els.map((e) => e.getAttribute('transform')));
  expect(new Set(xs.map((t) => t!.match(/translate\(([\d.]+)/)![1])).size).toBe(2);
  await page.screenshot({ path: 'test-results/legend-look.png' });
  expect(errors).toEqual([]);
});

test('type a label for one point on the quick bar; center a dragged legend over the plot', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  await svg.locator('[data-el="point"][data-i="1"]').last().click({ button: 'right', force: true });
  const field = page.getByRole('toolbar', { name: 'Quick format' }).getByRole('textbox', { name: 'Label' });
  await field.fill('Day 50 rebound');
  await field.press('Enter');
  await expect(svg.locator('[data-el="point-label"]')).toHaveText('Day 50 rebound');

  // Center the legend over the plot: its middle lines up with the plot's.
  const legend = svg.locator('[data-el="legend"]').first();
  await legend.click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: 'Center over the plot' }).click();
  await expect
    .poll(async () => {
      const a = (await legend.boundingBox())!;
      const b = (await svg.locator('[data-el="plot"]').boundingBox())!;
      return Math.abs(a.x + a.width / 2 - (b.x + b.width / 2));
    })
    .toBeLessThan(1.5);
  await page.screenshot({ path: 'test-results/center-label.png' });
  expect(errors).toEqual([]);
});
