import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('control chart with capability, and a graph of the chart', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Tablet weight');
  await page.getByRole('button', { name: 'Analyze', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Control chart and process capability/ }).click();
  await dialog.getByLabel('Values per subgroup').fill('5');
  await dialog.getByLabel('Lower (LSL)').fill('244');
  await dialog.getByLabel('Upper (USL)').fill('256');
  await dialog.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.locator('.results-summary')).toContainText('out-of-control signal');
  await expect(page.locator('.spc-panel')).toHaveCount(2);
  await expect(page.locator('.spc-pt.bad').first()).toBeAttached();
  await page.getByRole('tab', { name: 'Capability' }).click();
  await expect(page.locator('.results-sheet')).toContainText('Cpk');
  await page.getByRole('tab', { name: 'Control chart' }).click();
  await page.getByRole('button', { name: 'Make a graph of this chart' }).click();
  await expect(page.locator('main svg[role="img"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('gauge R&R finds the columns by itself', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Multiple variables', 'Gauge study');
  await page.getByRole('button', { name: 'Analyze', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Gauge R&R/ }).click();
  await dialog.getByLabel('Tolerance (USL − LSL), optional').fill('6');
  await dialog.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.locator('.results-summary')).toContainText('6 distinct categories');
  await expect(page.locator('.results-sheet')).toContainText('Marginal');
  expect(errors).toEqual([]);
});
