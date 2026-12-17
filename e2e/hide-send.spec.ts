import { expect, test } from '@playwright/test';
import { openExample, watchErrors, formatTab } from './helpers';

test('a point hides on the graph only', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Dose-response curves');
  await page.locator('.family-tabs [title^="Graph"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const point = svg.locator('[data-el="point"]').nth(5);
  await point.click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: /^Hide this point/ }).click();
  const chip = page.locator('.graph-hidden-chip');
  await expect(chip).toContainText('1');
  await page.screenshot({ path: 'test-results/hidden-chip.png' });
  await chip.getByRole('button', { name: 'Show all' }).click();
  await expect(chip).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('a fit draws with its data line, and goes to a data table', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const g2 = page.locator('main svg[role="img"]').first();
  const box = (await g2.boundingBox())!;
  await page.mouse.click(box.x + box.width - 30, box.y + 30, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Fit a curve/ }).hover();
  await page.getByRole('menuitemradio', { name: /^One phase decay/ }).click();
  await expect(g2.locator('[data-el="curve"]').first()).toBeAttached();
  // The fit and the connecting line together.
  await formatTab(page, 'Analysis');
  await page.getByRole('checkbox', { name: 'Also connect the data points' }).check();
  await page.screenshot({ path: 'test-results/fit-and-line.png' });

  await page.locator('.family-tabs [title^="Results:"]').click();
  await page.locator('[data-graph-results]').click();
  await page.getByRole('menuitem', { name: /Curve and residuals/ }).click();
  await expect(page.getByRole('textbox', { name: 'Sheet name' })).toHaveValue(/curve and residuals$/);
  await expect(page.getByRole('columnheader', { name: 'Residuals: Control' })).toBeVisible();
  expect(errors).toEqual([]);
});
