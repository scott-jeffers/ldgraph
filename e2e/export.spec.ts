import { test, expect } from '@playwright/test';
import { openSample, watchErrors } from './helpers';
import { PICTURE_FORMATS } from '../src/graph/exportGraph';

// A graph exports in every picture format, and the project saves to a file.
test('export a graph in every format and save the project', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
  await expect(page.locator('main svg[role="img"]').first()).toBeVisible();

  for (const f of PICTURE_FORMATS) {
    const pending = page.waitForEvent('download');
    const picture = page.getByRole('button', { name: 'Picture', exact: true });
    if (await picture.isVisible()) await picture.click();
    else {
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Picture' }).click();
    }
    await page.getByRole('menuitem', { name: f.label }).click();
    const file = await pending;
    expect(file.suggestedFilename().toLowerCase()).toMatch(new RegExp(`\\.${f.v === 'tiff' ? 'tiff?' : f.v}$`));
  }

  const saved = page.waitForEvent('download');
  // Chromium saves in place through a file picker; Download a copy is the plain download.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menuitem', { name: /Download a copy|^Save$/ }).first().click();
  expect((await saved).suggestedFilename()).toMatch(/\.ldgraph$/);
  expect(errors).toEqual([]);
});
