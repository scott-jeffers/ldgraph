import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openSample, watchErrors } from './helpers';

async function makeGraph(page: import('@playwright/test').Page) {
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
  await expect(page.locator('main svg[role="img"]').first()).toBeVisible();
}

// A report starts from a template, shows the project as it prints, and saves as a web page.
test('make a report from a template and save it', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await makeGraph(page);
  await page.getByRole('button', { name: 'New report', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Whole project' }).click();
  await expect(page.locator('.report')).toBeVisible();
  const preview = page.frameLocator('.report-page iframe');
  await expect(preview.locator('svg').first()).toBeVisible();
  await expect(preview.locator('table.data').first()).toBeVisible();

  const before = await page.locator('.report-list > li').count();
  await page.getByRole('button', { name: /^Add/ }).click();
  await page.getByRole('menuitem', { name: 'Heading' }).click();
  await expect(page.locator('.report-list > li')).toHaveCount(before + 1);
  await page.getByLabel('Heading text').last().fill('Summary for the lab meeting');
  await expect(preview.getByText('Summary for the lab meeting')).toBeVisible();

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Web page (HTML)' }).click();
  expect((await saved).suggestedFilename()).toMatch(/\.html$/);
  expect(errors).toEqual([]);
});

// A PNG exported from a graph holds a link; dropping it back on the app reopens the graph.
test('drop an exported graph picture to reopen it', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await makeGraph(page);
  const pending = page.waitForEvent('download');
  const picture = page.getByRole('button', { name: 'Picture', exact: true });
  if (await picture.isVisible()) await picture.click();
  else {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Picture' }).click();
  }
  await page.getByRole('menuitem', { name: /^PNG/ }).click();
  const file = await pending;
  const bytes = readFileSync((await file.path())!);
  expect(bytes.includes(Buffer.from('ldgraph-link'))).toBe(true);

  await page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], 'graph.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, bytes.toString('base64'));
  await expect(page.getByText(/Opened the graph saved inside graph\.png/)).toBeVisible();
  await expect(page.locator('main svg[role="img"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});
