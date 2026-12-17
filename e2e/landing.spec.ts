import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

// The landing page lives at the site root and the app at /app/. Old addresses that meant
// the app (share links, ?theme=, installed copies, unknown paths) must still reach it.

test('landing page opens the app', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Change a number');
  await expect(page.locator('#grid .card')).toHaveCount(6);
  await page.locator('header').getByRole('link', { name: 'Open the app' }).click();
  await expect(page).toHaveURL(/\/app\/$/);
  await expect(page.getByRole('heading', { name: /Welcome to LDGraph/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('section links stay on the landing page', async ({ page }) => {
  await page.goto('/#demos');
  await expect(page).toHaveURL(/\/#demos$/);
  await expect(page.getByRole('heading', { name: 'See it working' })).toBeVisible();
});

test('old share links and settings in the address go on to the app', async ({ page }) => {
  await page.goto('/#share=1.notaproject');
  await expect(page).toHaveURL(/\/app\/(#share=1\.notaproject)?$/);
  await page.goto('/?theme=notebook');
  await expect(page).toHaveURL(/\/app\/\?theme=notebook/);
});

test('a share link pasted into an open landing page goes on to the app', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Change a number');
  await page.evaluate(() => (location.hash = '#share=1.notaproject'));
  await expect(page).toHaveURL(/\/app\/(#share=1\.notaproject)?$/);
});

test('unknown old paths go on to the app', async ({ page }) => {
  await page.goto('/some/old/path');
  await expect(page).toHaveURL(/\/app\/$/);
});

test('an installed copy opening the old start address goes straight to the app', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q.includes('display-mode: standalone') ? ({ matches: true, media: q } as MediaQueryList) : real(q));
  });
  await page.goto('/');
  await expect(page).toHaveURL(/\/app\/$/);
});

test('people who already use the app see Continue', async ({ page }) => {
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: /Welcome to LDGraph/ })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Continue in LDGraph' })).toBeVisible();
});

test('landing page fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test('the working table on the landing page recalculates and excludes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  const result = page.locator('#sp-result');
  await expect(result).toContainText('P < 0.0001');
  // A value changed in the table moves the mean, the graph and the test.
  await page.getByRole('textbox', { name: 'Drug, row 1' }).fill('460');
  await expect(page.locator('td.fx[data-f="mean"][data-c="1"]')).toHaveText('320.0');
  await expect(result).toContainText('P = 0.0');
  // A point selected on the graph is excluded from the test and struck through in the table.
  await page.getByRole('button', { name: /^Vehicle, row 4: 501\./ }).click();
  await expect(result).toContainText('1 value excluded');
  await expect(page.locator('td.fx[data-f="mean"][data-c="0"]')).toHaveText('416.4');
  await expect(page.getByRole('button', { name: /^Vehicle, row 4: 501, excluded/ })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('the Claude section shows the connector address', async ({ page }) => {
  await page.goto('/#claude');
  await expect(page).toHaveURL(/\/#claude$/);
  await expect(page.locator('#mcp-url')).toHaveText(/^https:\/\/.+\/mcp$/);
});
