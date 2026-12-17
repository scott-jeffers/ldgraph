import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('a free-form layout shows a live data table, and every layout exports as one PDF', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.getByRole('button', { name: 'New layout' }).click();
  await page.getByRole('radio', { name: 'Free-form' }).click();
  await page.getByRole('combobox', { name: 'Table' }).selectOption({ label: 'Data: Plant growth' });
  const pageSvg = page.locator('main svg[role="img"]').first();
  await expect(pageSvg).toContainText('Plant growth');

  // Whole-sheet presets set both sides of the page.
  await page.getByRole('combobox', { name: 'Size' }).selectOption({ label: 'A4 sheet, 180 × 267 mm' });
  await expect(pageSvg).toHaveAttribute('width', '180mm');
  await expect(pageSvg).toHaveAttribute('height', '267mm');

  await page.getByRole('button', { name: 'New layout' }).click();
  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export every layout as one PDF' }).click();
  expect((await pdf).suggestedFilename()).toMatch(/-figures\.pdf$/);
  expect(errors).toEqual([]);
});

test('with nothing chosen, Same size and Center on page work on every graph', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.getByRole('button', { name: 'New layout' }).click();
  await page.getByRole('radio', { name: 'Free-form' }).click();
  const pick = page.getByRole('combobox', { name: 'Graph' });
  const graphName = (await pick.locator('option').nth(1).textContent())!;
  await pick.selectOption({ label: graphName });
  const boxes = page.locator('main svg [data-item]');
  expect(await boxes.count()).toBeGreaterThanOrEqual(2);
  // Nothing chosen: the whole-page tools appear.
  await page.locator('.desk').first().click({ position: { x: 6, y: 6 } });
  const all = page.locator('fieldset[data-learn="layout-all"]');
  await expect(all).toBeVisible();
  await all.getByRole('button', { name: /Same size/ }).click();
  await page.getByRole('menuitem', { name: 'As the smallest' }).click();
  const sizes = await boxes.evaluateAll((els) => els.map((e) => `${e.getAttribute('width')}x${e.getAttribute('height')}`));
  expect(new Set(sizes).size).toBe(1);
  await all.getByRole('button', { name: 'Center on page' }).click();
  // Everything together now sits in the middle of the page.
  const off = await page.evaluate(() => {
    const svg = document.querySelector('main svg[role="img"]') as SVGSVGElement;
    const vb = svg.viewBox.baseVal;
    const r = [...svg.querySelectorAll('[data-item]')].map((e) => ({ x: +e.getAttribute('x')!, y: +e.getAttribute('y')!, w: +e.getAttribute('width')!, h: +e.getAttribute('height')! }));
    const x0 = Math.min(...r.map((b) => b.x)), x1 = Math.max(...r.map((b) => b.x + b.w));
    const y0 = Math.min(...r.map((b) => b.y)), y1 = Math.max(...r.map((b) => b.y + b.h));
    return [Math.abs((x0 + x1) / 2 - vb.width / 2), Math.abs((y0 + y1) / 2 - vb.height / 2)];
  });
  expect(off[0]).toBeLessThan(2);
  expect(off[1]).toBeLessThan(2);
  // Choosing one hides the whole-page tools.
  await boxes.first().click();
  await expect(all).toBeHidden();
  expect(errors).toEqual([]);
});
