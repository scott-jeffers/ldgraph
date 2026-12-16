import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('an XY graph can be drawn as bars after a step, and the table can change type and back', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'XY', 'Bacterial growth');
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
  // Bars fit an XY table after a step; the step is named under the graph.
  await page.locator('.format .type-grid button.step').filter({ has: page.locator('span', { hasText: /^Bars$/ }) }).click();
  await expect(page.locator('.step-caption')).toContainText('Bar of the mean at each X');
  await expect(page.locator('main svg[role="img"] rect').first()).toBeAttached();

  // Change the table itself to Grouped, keeping a copy; one undo puts it back.
  await page.getByRole('button', { name: 'Change the table type instead' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'Grouped' })).toHaveAttribute('aria-checked', 'true');
  await dialog.getByRole('button', { name: 'Change to Grouped' }).click();
  await expect(page.locator('.sheet-kind')).toContainText('Grouped');
  await expect(page.locator('.nav-item', { hasText: '(as XY)' })).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.locator('.sheet-kind')).toContainText('XY');
  expect(errors).toEqual([]);
});
