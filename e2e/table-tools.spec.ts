import { test, expect } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('find and replace in a data table', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  const grid = page.getByRole('region', { name: /data$/ });
  await grid.focus();
  await page.keyboard.press('Control+h');
  const bar = page.getByRole('search', { name: 'Find in this table' });
  await bar.getByLabel('Find', { exact: true }).fill('4.17');
  await expect(bar.getByRole('status')).toHaveText('1 of 2');
  await bar.getByLabel('Replace with').fill('4.2');
  await bar.getByRole('button', { name: 'All' }).click();
  await expect(bar.getByRole('status')).toHaveText('No matches');
  await bar.getByLabel('Find', { exact: true }).fill('4.2');
  await expect(bar.getByRole('status')).toHaveText('1 of 2');
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('gridcell', { name: '4.17' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('in a language that writes decimals with a comma', () => {
  test.use({ locale: 'de-DE' });
  test('typing 2,5 stores two and a half', async ({ page }) => {
    // Number entry follows the locale; the interface language is chosen separately.
    await page.addInitScript(() => localStorage.setItem('ldgraph.lang', 'en'));
    await openSample(page, 'Column', 'Plant growth');
    const cell = page.locator('td[data-r="0"][data-c="0"]');
    await cell.click();
    await page.keyboard.type('2,5');
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText('2.5');
  });
});
