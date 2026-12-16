import { test, expect } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('back up every project, then restore the backup alongside them', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.getByRole('button', { name: 'Home', exact: true }).click();

  const note = page.locator('.storage-note');
  await expect(note).toContainText('Not backed up yet.');
  const pending = page.waitForEvent('download');
  await note.getByRole('button', { name: 'Back up all projects' }).click();
  const zip = await pending;
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  await expect(note).toContainText('Last backup today.');

  const chooser = page.waitForEvent('filechooser');
  await note.getByRole('button', { name: 'Restore from a backup' }).click();
  await (await chooser).setFiles(await zip.path());
  await expect(page.getByText(/Restored 1 project/)).toBeVisible();
  await expect(page.locator('.recent-row')).toHaveCount(2);
  expect(errors).toEqual([]);
});
