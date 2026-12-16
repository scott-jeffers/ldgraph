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
