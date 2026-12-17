import { expect, test, type Page } from '@playwright/test';
import { openExample, watchErrors, formatTab } from './helpers';

const shots = process.env.SHOTS;

/** Run a t test from the graph's Format panel, then open its results. */
async function runTTest(page: Page) {
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  await formatTab(page, 'Analysis');
  await page.locator('[data-section="significance"]').getByRole('button', { name: /Run Unpaired t test and add brackets/ }).click();
  await page.locator('.family-tabs [title^="Results:"]').first().click();
}

test('graph a t test difference, custom axis ticks, fonts and swatch menus', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Body temperature by sex');
  await runTTest(page);
  // The Graph button suggests the difference with its CI first.
  await page.locator('[data-graph-results]').click();
  if (shots) await page.screenshot({ path: `${shots}/1-graph-menu.png` });
  await page.getByRole('menuitem', { name: /Difference with its 95% CI/ }).click();
  const svg = page.locator('main svg[role="img"]').first();
  await expect(svg).toContainText('female − male');
  await expect(svg).toContainText('Difference (95% CI)');
  if (shots) await page.screenshot({ path: `${shots}/2-difference.png` });
  await page.locator('.family-tabs [title^="Graph:"]').first().click();

  // Custom Y ticks with labels, from the axis's right-click menu.
  await svg.locator('[data-el="axis-y"] rect').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: 'Custom range and ticks…' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: 'At these values' }).check();
  await dlg.getByPlaceholder('0, 50, 100, 150').fill('0, 50, 100');
  await dlg.getByRole('textbox', { name: 'Tick labels' }).fill('none, , 100 °F');
  if (shots) await page.screenshot({ path: `${shots}/3-axis-dialog.png` });
  await dlg.getByRole('button', { name: 'Done' }).click();
  await expect(svg).toContainText('100 °F');
  await expect(svg).toContainText('none');
  await expect(svg).not.toContainText('120');

  // Fonts from the background menu, each in its own face.
  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + box.width - 12, box.y + 40, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Font/ }).hover();
  await expect(page.getByRole('menuitemradio', { name: 'Times New Roman' })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/4-font-menu.png` });
  await page.getByRole('menuitemradio', { name: 'Times New Roman' }).click();
  await expect(svg).toHaveAttribute('font-family', /Times New Roman/);

  // The data graph: color and shape menus show the swatch and the marker.
  const data = page.locator('main svg[role="img"]').first();
  await data.locator('[data-el="series"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Color/ }).hover();
  await expect(page.getByRole('menuitemradio', { name: 'Eosin pink' })).toBeVisible();
  await expect(page.locator('.cm .cm-item .cm-swatch').nth(3)).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/5-color-menu.png` });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await data.locator('[data-el="series"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Marker shape/ }).hover();
  await expect(page.getByRole('menuitemradio', { name: 'Diamond' })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/6-shape-menu.png` });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('make a presentation table from results and restyle it', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Body temperature by sex');
  await runTTest(page);
  await page.locator('.results').click({ button: 'right', position: { x: 600, y: 300 } });
  await page.getByRole('menuitem', { name: 'Make a presentation table' }).click();
  const page1 = page.locator('main svg[role="img"]').first();
  await expect(page1).toContainText('Unpaired t test');
  // Choose the table and switch it to the banded style in Georgia.
  await page.locator('.free-item').first().click({ force: true });
  await page.getByRole('radio', { name: 'Banded' }).click();
  await page.locator('label.field', { hasText: 'Font' }).locator('select').selectOption('georgia');
  await expect(page1.locator('g[font-family^="Georgia"]').first()).toBeAttached();
  if (shots) await page.screenshot({ path: `${shots}/7-table.png` });
  expect(errors).toEqual([]);
});
