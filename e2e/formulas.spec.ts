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

test('formulas: type = then click, drag or use the arrows to point at cells', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'XY', 'Bacterial growth');
  await page.locator('.family-tabs [title^="Data table:"]').first().click();
  const lastCol = await page.locator('.hdr-cols th').count();
  await page.getByRole('button', { name: 'Add a data set' }).click();
  const at = (r: number, c: number) => page.locator(`[data-r="${r}"][data-c="${c}"]`);
  const num = async (r: number, c: number) => Number((await at(r, c).innerText()).replace('−', '-'));
  const bar = page.getByLabel('Formula or value of the picked cell');
  // = then a click writes that cell's reference; the formula stays open.
  await at(0, lastCol).click();
  await page.keyboard.type('=');
  await at(2, 1).click();
  await expect(page.locator('.cell-edit')).toHaveValue('=B3');
  await expect(at(2, 1)).toHaveClass(/\bpt\b/);
  await page.screenshot({ path: 'test-results/point.png' });
  await page.keyboard.press('Enter');
  await expect(at(0, lastCol)).toHaveText(String(await num(2, 1)));
  // =SUM( then a drag writes a range.
  await at(1, lastCol).click();
  await page.keyboard.type('=SUM(');
  await at(0, 1).hover();
  await page.mouse.down();
  await at(2, 1).hover();
  await page.mouse.up();
  await page.keyboard.type(')');
  await expect(page.locator('.cell-edit')).toHaveValue('=SUM(B1:B3)');
  await page.keyboard.press('Enter');
  const sum = (await num(0, 1)) + (await num(1, 1)) + (await num(2, 1));
  await expect.poll(async () => num(1, lastCol)).toBeCloseTo(sum, 6);
  // = then an arrow key points at the cell beside it.
  await at(3, lastCol).click();
  await page.keyboard.type('=');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.cell-edit')).toHaveValue(`=${String.fromCharCode(64 + lastCol)}3`);
  await page.keyboard.press('Escape');
  // The formula bar points too.
  await at(4, lastCol).click();
  await bar.click();
  await bar.fill('=');
  await at(0, 1).click();
  await expect(bar).toHaveValue('=B1');
  await page.keyboard.press('Enter');
  await at(4, lastCol).click();
  await expect(bar).toHaveValue('=B1');
  expect(errors).toEqual([]);
});

test('Analyze: groups that are not built yet start folded and open with their arrow', async ({ page }) => {
  await openSample(page, 'XY', 'Bacterial growth');
  await page.locator('.family-tabs').getByTitle('Analyze this table').click();
  const dialog = page.getByRole('dialog');
  const ml = dialog.getByRole('button', { name: /Machine learning/ });
  await expect(ml).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('.an-item.later')).toHaveCount(0);
  await ml.click();
  await expect(ml).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.locator('.an-item.later').first()).toHaveText(/^Decision tree/);
  await page.screenshot({ path: 'test-results/analyze-fold.png' });
});
