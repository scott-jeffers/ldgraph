import { expect, test } from '@playwright/test';
import { openSample, watchErrors, formatTab } from './helpers';

test('an XY table takes an X error column and its graph shows horizontal error bars', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'XY', 'Bacterial growth');
  await page.getByRole('checkbox', { name: 'X error column' }).check();
  await expect(page.locator('th.x-head', { hasText: '± X' })).toBeVisible();
  await page.locator('[data-r="0"][data-c="1"]').click();
  await page.keyboard.type('0.5');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-r="0"][data-c="1"]')).toHaveText('0.5');
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
  const svg = page.locator('main svg[role="img"]').first();
  // One bar per data set with a value in that row.
  await expect(svg.locator('[data-el="x-error"]').first()).toBeAttached();
  await formatTab(page, 'Data');
  await page.getByRole('checkbox', { name: 'Show X error bars' }).uncheck();
  await expect(svg.locator('[data-el="x-error"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
