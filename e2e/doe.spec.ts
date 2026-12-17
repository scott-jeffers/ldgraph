import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('design an experiment makes a randomized table of runs', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Multiple variables', 'Iris flowers');
  await page.getByRole('button', { name: 'New table' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('option', { name: 'Multiple variables', exact: true }).click();
  await dialog.getByRole('button', { name: 'Design an experiment…' }).click();
  const dx = page.getByRole('dialog', { name: 'Design an experiment' });
  await dx.getByRole('radio', { name: /^Box-Behnken/ }).click();
  await expect(dx.getByRole('button', { name: 'Make the table (16 runs)' })).toBeVisible();
  await dx.getByRole('radio', { name: /^Central composite/ }).click();
  await dx.getByRole('radio', { name: 'Rotatable' }).click();
  await expect(dx).toContainText('outside your low and high settings');
  await dx.getByRole('button', { name: /^Make the table/ }).click();
  await expect(page.locator('.family-tabs')).toContainText('Design: Central composite');
  expect(errors).toEqual([]);
});

test('fit a designed experiment and find the best settings in the profiler', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Multiple variables', 'Granulation design');
  await page.getByRole('button', { name: 'Analyze', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Fit a designed experiment/ }).click();
  await expect(dialog.getByRole('radiogroup', { name: 'Binder (%)' }).getByRole('radio', { name: 'Factor' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radiogroup', { name: 'Hardness (kp)' }).getByRole('radio', { name: 'Response' })).toHaveAttribute('aria-checked', 'true');
  await dialog.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.locator('.results-summary')).toContainText('the model explains');
  await page.getByRole('tab', { name: 'Stationary point: Dissolution (%)' }).click();
  await expect(page.locator('.results-sheet')).toContainText('Maximum');
  await page.getByRole('tab', { name: 'Profiler' }).click();
  await expect(page.locator('.prof-plot')).toHaveCount(6);
  await page.getByLabel('Goal for Dissolution (%)').selectOption('maximize');
  await page.getByRole('button', { name: 'Find best settings' }).click();
  await expect(page.locator('.toast, [role="status"]').filter({ hasText: 'Best settings found' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Make a contour plot' }).click();
  await expect(page.locator('main svg[role="img"] desc').first()).toBeAttached();
  expect(errors).toEqual([]);
});
