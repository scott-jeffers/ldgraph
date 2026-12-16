import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openSample, watchErrors } from './helpers';

test('help opens with F1, searches, and checks a result against its data', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');

  await page.keyboard.press('F1');
  const help = page.getByRole('complementary', { name: 'Help' });
  await expect(help).toBeVisible();
  await help.getByLabel('Search help').fill('error bars');
  await help.getByRole('button', { name: /SD, SEM and error bars/ }).click();
  await expect(help.getByRole('heading', { name: 'SD, SEM and error bars' })).toBeVisible();
  await page.keyboard.press('F1');
  await expect(help).toHaveCount(0);

  await page.locator('.family-tabs').getByTitle('Analyze this table').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.an-item', { hasText: 'One-way ANOVA' }).click();
  await dialog.getByRole('button', { name: 'Run analysis' }).click();
  await page.getByRole('button', { name: 'About this test' }).click();
  await expect(help.getByRole('heading', { name: 'One-way ANOVA', exact: true })).toBeVisible();
  const checks = help.getByRole('region', { name: 'Checks on your data' });
  await expect(checks).toContainText('Brown-Forsythe');
  await expect(checks).toContainText('Looks fine');

  const r = await new AxeBuilder({ page }).include('.help').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  expect(errors).toEqual([]);
});
