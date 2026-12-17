import { expect, test } from '@playwright/test';
import { openExample, watchErrors, formatTab } from './helpers';

test('fit a curve from the graph menu, then graph a best-fit value from the results', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + box.width - 30, box.y + 30, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Fit a curve/ }).hover();
  const decay = page.getByRole('menuitemradio', { name: /^One phase decay/ });
  await expect(decay).toContainText('suggested');
  await decay.click();
  await expect(page.locator('main svg[role="img"] [data-el="curve"]').first()).toBeAttached();
  await expect(page.locator('.family-tabs [title^="Results:"]')).toHaveCount(1);

  await page.locator('.family-tabs [title^="Results:"]').click();
  await page.locator('tr.graphable', { hasText: 'Half-life' }).first().click();
  await page.getByRole('button', { name: 'Graph this value' }).click();
  await expect(page.locator('main svg[role="img"]').first()).toContainText('Half-life');
  await expect(page.locator('main svg[role="img"]').first()).toContainText('Treated');
  expect(errors).toEqual([]);
});

test('a column graph gets comparison brackets with one click, and its colors from a dropdown', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Body temperature by sex');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const section = page.locator('[data-section="significance"]');
  await formatTab(page, 'Analysis');
  await section.getByRole('button', { name: /Run Unpaired t test and add brackets/ }).click();
  await expect(page.locator('main svg[role="img"] [data-el="bracket"]').first()).toBeAttached();
  await formatTab(page, 'Graph');
  await page.locator('.palette-button').click();
  await page.getByRole('option', { name: /Harbor/ }).click();
  await expect(page.locator('.palette-button')).toContainText('Harbor');
  expect(errors).toEqual([]);
});
