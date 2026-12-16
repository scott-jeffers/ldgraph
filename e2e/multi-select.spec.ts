import { expect, test } from '@playwright/test';
import { openExample, watchErrors } from './helpers';

test('Ctrl and Shift+click pick several sheets, one menu deletes them all', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  const nav = page.locator('.navigator');
  const items = nav.locator('.nav-item[data-sheet]');
  const before = await items.count();
  expect(before).toBeGreaterThanOrEqual(2);
  // The open table plus a Ctrl+click on the last sheet, then Shift extends from there.
  await items.nth(before - 1).click({ modifiers: ['ControlOrMeta'] });
  await expect(nav.locator('.nav-pickbar')).toContainText('2 selected');
  await items.nth(0).click({ modifiers: ['Shift'] });
  await expect(nav.locator('.nav-item.picked')).toHaveCount(before);
  await items.nth(0).click({ button: 'right' });
  await expect(page.locator('.cm-heading')).toContainText(`${before} selected`);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('menuitem', { name: `Delete ${before}…` }).click();
  await expect(items).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(items).toHaveCount(before);
  expect(errors).toEqual([]);
});

test('drag a sheet tab to move it, Ctrl+drag to copy it', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  const tabs = page.locator('.family-tabs');
  await tabs.locator('[data-kind="graph"]').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  const graphs = tabs.locator('[data-kind="graph"]');
  await expect(graphs).toHaveCount(2);
  const names = async () => (await graphs.locator('.ft-label').allTextContents()).map((s) => s.trim());
  const [first, second] = await names();
  // Drag the second graph tab to the left half of the first.
  const a = (await graphs.nth(0).boundingBox())!;
  const b = (await graphs.nth(1).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 20, b.y + b.height / 2, { steps: 3 });
  await page.mouse.move(a.x + 6, a.y + a.height / 2, { steps: 5 });
  await expect(tabs.locator('.tab-caret')).toBeVisible();
  await expect(graphs.nth(1)).toHaveClass(/lifted/);
  await page.mouse.up();
  await expect.poll(names).toEqual([second, first]);

  // Ctrl+drag copies.
  const c = (await graphs.nth(0).boundingBox())!;
  await page.keyboard.down('Control');
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2 + 30, c.y + c.height / 2, { steps: 3 });
  const end = (await graphs.nth(1).boundingBox())!;
  await page.mouse.move(end.x + end.width - 4, end.y + end.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Control');
  await expect(graphs).toHaveCount(3);
  expect(errors).toEqual([]);
});
