import { expect, test } from '@playwright/test';
import { openSample } from './helpers';

test('the documentation site searches its pages and links back to the app', async ({ page }) => {
  await page.goto('/docs/index.html');
  await page.getByRole('searchbox', { name: 'Search the documentation' }).fill('ec50');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('matches');
  await page.locator('main').getByRole('link', { name: /Nonlinear regression/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Nonlinear regression/);
  await expect(page.locator('.side a[aria-current="page"]')).toHaveText(/Nonlinear regression/);
  await page.getByRole('link', { name: 'Quick start' }).first().click();
  await expect(page.locator('.steps li')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Open LDGraph' })).toHaveAttribute('href', '../app/');
});

test('help in the app links to the same page on the site', async ({ page }) => {
  await openSample(page, 'Column', 'Plant growth');
  await page.keyboard.press('F1');
  await page.getByRole('complementary', { name: 'Help' }).getByRole('button', { name: /^How LDGraph is organized/ }).click();
  await expect(page.getByRole('link', { name: 'Open this page on the documentation site' })).toHaveAttribute('href', '/docs/start.html');
});
