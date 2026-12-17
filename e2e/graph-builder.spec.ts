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
  // An empty builder offers starters made from the table's columns.
  await expect(gb.getByRole('button', { name: /with a smooth curve/ })).toBeVisible();

  await gb.getByRole('button', { name: 'Verbal score', exact: true }).dragTo(gb.locator('[data-zone="x"]'));
  await gb.getByRole('button', { name: 'Math score', exact: true }).dragTo(gb.locator('[data-zone="y"]'));
  await gb.getByRole('button', { name: 'Region', exact: true }).dragTo(gb.locator('[data-zone="color"]'));
  await gb.getByLabel('Column for Split across').selectOption({ label: 'Year' });
  await expect(gb.getByLabel('Column for X')).toHaveValue(/.+/);
  // Columns sit in zones as chips that drag to another zone.
  await expect(gb.locator('[data-zone="x"] .gb-chip')).toHaveText(/Verbal score/);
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

// Starters, moving a column between zones, splitting across and down, undo, and the Look panel.
test('graph builder: starters, move chips, grid, undo, colors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/app/');
  await page.locator('.ex-card').filter({ hasText: 'State test scores (synthetic)' }).click();
  const gb = page.getByRole('dialog', { name: /^Graph builder/ });
  await gb.getByRole('button', { name: /as box plots with every value/ }).click();
  const plot = gb.getByRole('img', { name: 'Preview of the graph' });
  await expect(plot).toBeVisible();
  await expect(gb.getByLabel('Show every value on top')).toBeChecked();
  // Move Region from X to Color by dragging its chip.
  await gb.locator('[data-zone="x"] .gb-chip').dragTo(gb.locator('[data-zone="color"]'));
  await expect(gb.locator('[data-zone="color"] .gb-chip')).toHaveText(/Region/);
  await expect(gb.locator('[data-zone="x"] .gb-chip')).toHaveCount(0);
  // Split across by Region and down by Year: a grid with Year labels down the side.
  await gb.getByRole('button', { name: 'Math score', exact: true }).dragTo(gb.locator('[data-zone="x"]'));
  await gb.getByLabel('Column for Split across').selectOption({ label: 'Region' });
  await gb.getByLabel('Column for Split down').selectOption({ label: 'Year' });
  await expect(plot.getByText('2005', { exact: true })).toBeVisible();
  await gb.getByRole('radio', { name: 'Points' }).click();
  await gb.getByRole('radio', { name: 'Smooth curve' }).click();
  // Undo steps back: Split down is empty again.
  for (let k = 0; k < 3; k++) await gb.getByRole('button', { name: 'Undo' }).click();
  await expect(gb.getByLabel('Column for Split down')).toHaveValue('');
  // Give two regions one color.
  await gb.getByLabel('Column for Split across').selectOption('');
  await gb.getByLabel('Column for Color').selectOption({ label: 'Region' });
  await gb.getByRole('list', { name: 'Groups and their colors' }).getByLabel('Northeast').check();
  await gb.getByRole('list', { name: 'Groups and their colors' }).getByLabel('South').check();
  await gb.getByRole('group', { name: 'Color for the ticked groups' }).getByRole('button').nth(7).click();
  await expect(gb.getByRole('button', { name: "Back to the palette's colors" })).toBeVisible();
  await gb.getByRole('button', { name: 'Start over' }).click();
  await expect(gb.getByRole('button', { name: /with a smooth curve/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/graph-builder.png' });
  expect(errors).toEqual([]);
});
