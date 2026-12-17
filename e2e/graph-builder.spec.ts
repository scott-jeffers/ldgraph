import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('ldgraph.tour', 'seen');
    } catch {
      /* sandboxed frame */
    }
  });
});

// The synthetic example opens from the start screen into the graph builder; columns drag
// into zones, and Make this a graph gives ordinary graphs in a layout.
test('graph builder: drag columns, preview panels, make graphs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/app/');
  await page.locator('.ex-card').filter({ hasText: 'State test scores (synthetic)' }).click();
  const gb = page.getByRole('dialog', { name: /^Graph builder/ });
  await expect(gb).toBeVisible();
  await expect(gb.getByText('Drop a column on Y to start.')).toBeVisible();

  await gb.getByRole('button', { name: 'Verbal score' }).dragTo(gb.locator('[data-zone="x"]'));
  await gb.getByRole('button', { name: 'Math score' }).dragTo(gb.locator('[data-zone="y"]'));
  await gb.getByRole('button', { name: 'Region' }).dragTo(gb.locator('[data-zone="color"]'));
  await gb.getByLabel('Column for Panels').selectOption({ label: 'Year' });
  await expect(gb.getByLabel('Column for X')).toHaveValue(/.+/);
  const plot = gb.getByRole('img', { name: 'Preview of the graph' });
  await expect(plot).toBeVisible();
  await expect(plot.getByText('2008', { exact: true })).toBeVisible();
  await gb.getByRole('radio', { name: 'Straight line' }).click();

  await gb.getByRole('button', { name: 'Make this a graph' }).click();
  await expect(gb).toHaveCount(0);
  await expect(page.getByText(/Made 8 graphs from the builder/)).toBeVisible();
  await expect(page.locator('.sheet-kind')).toContainText('Layout, 9 panels');
  expect(errors).toEqual([]);
});

// Category columns show their labels, and typing a new label adds it.
test('category column takes text labels', async ({ page }) => {
  await page.goto('/app/');
  await page.locator('.ex-card').filter({ hasText: 'State test scores (synthetic)' }).click();
  await page.getByRole('dialog', { name: /^Graph builder/ }).getByRole('button', { name: 'Cancel' }).click();
  const cell = page.locator('.grid td.cat').nth(1);
  await expect(cell).toHaveText(/Northeast|Midwest|South|West/);
  await cell.dblclick();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Pacific');
  await page.keyboard.press('Enter');
  await expect(page.locator('.grid td.cat').nth(1)).toHaveText('Pacific');
});
