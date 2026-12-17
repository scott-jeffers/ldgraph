import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('shelf life from the stability sample, with the chart and the poolability test', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'XY', 'Tablet assay stability');
  await page.getByRole('button', { name: 'Analyze', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Stability and shelf life/ }).click();
  await dialog.getByLabel('Lower limit').fill('95');
  await dialog.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.locator('.results-summary')).toContainText('Shelf life 31.85');
  await expect(page.locator('.stab-svg')).toBeVisible();
  await expect(page.locator('.stab-shelf')).toBeAttached();
  await page.getByRole('tab', { name: 'Poolability' }).click();
  await expect(page.locator('.results-sheet')).toContainText('Equal slopes?');
  expect(errors).toEqual([]);
});
