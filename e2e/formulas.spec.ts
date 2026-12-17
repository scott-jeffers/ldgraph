import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('formulas: type one, see it computed and tinted, fill it down, and it follows the data', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'XY', 'Bacterial growth');
  await page.locator('.family-tabs [title^="Data table:"]').first().click();
  const lastCol = await page.locator('.hdr-cols th').count();
  // A new data set at the right: the column after the last.
  await page.getByRole('button', { name: 'Add a data set' }).click();
  const c = lastCol; // data-c of the new column (row-title column absent on XY)
  const cell = (r: number) => page.locator(`[data-r="${r}"][data-c="${c}"]`);
  await cell(0).click();
  await page.keyboard.type('=B1*2');
  await page.keyboard.press('Enter');
  const b1 = Number((await page.locator('[data-r="0"][data-c="1"]').innerText()).replace('−', '-'));
  await expect(cell(0)).toHaveText(String(b1 * 2));
  await expect(cell(0)).toHaveClass(/\bfx\b/);
  await cell(0).click();
  await expect(page.getByLabel('Formula or value of the picked cell')).toHaveValue('=B1*2');
  // Fill down three rows.
  await page.keyboard.down('Shift');
  await cell(3).click();
  await page.keyboard.up('Shift');
  await page.keyboard.press('Control+d');
  await cell(2).click();
  await expect(page.getByLabel('Formula or value of the picked cell')).toHaveValue('=B3*2');
  // Change the source value: the formula follows.
  await page.locator('[data-r="0"][data-c="1"]').click();
  await page.keyboard.type('50');
  await page.keyboard.press('Enter');
  await expect(cell(0)).toHaveText('100');
  // A broken formula says why and keeps the cell.
  await cell(1).click();
  await page.keyboard.type('=SUM(B1:B3');
  await page.keyboard.press('Enter');
  await expect(page.locator('.grid-flash')).toContainText('bracket');
  await page.screenshot({ path: 'test-results/formulas.png' });
  expect(errors).toEqual([]);
});
