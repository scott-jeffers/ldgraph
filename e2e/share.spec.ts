import { test, expect } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('share a project as a link, view it read only, then save a copy', async ({ page, context }) => {
  const errors = watchErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSample(page, 'Column', 'Plant growth');

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this project' });
  const field = dialog.getByRole('textbox', { name: 'Share link' });
  await expect(field).toHaveValue(/#share=1\./);
  await expect(dialog).toContainText('Short enough for anywhere');
  // The meter marks this link against each place's limit, and the list says what fits.
  await expect(dialog.locator('.share-you')).toHaveText('Your link');
  await expect(dialog.locator('.share-tick')).toHaveCount(3);
  await expect(dialog.locator('.share-fits dd.yes')).toHaveCount(3);
  const link = await field.inputValue();
  expect(new URL(link).search).toBe('');
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Someone else opens the link in a fresh browser: nothing in their library yet.
  const other = await context.browser()!.newContext();
  const viewer = await other.newPage();
  const viewerErrors = watchErrors(viewer);
  await viewer.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await viewer.goto(link.replace(/^https?:\/\/[^/]+/, 'http://localhost:4173'));
  await expect(viewer.locator('.shared-banner')).toContainText('Shared with you, view only.');
  await expect(viewer.locator('.save-chip.shared')).toHaveText('View only');
  await expect(viewer.locator('.navigator')).toContainText('Plant growth');

  // Edits are refused with a note.
  await viewer.locator('.sheet-name').fill('Renamed');
  await viewer.locator('.sheet-name').press('Enter');
  await expect(viewer.getByText('This shared project is view only.', { exact: false })).toBeVisible();

  // Saving a copy keeps it and makes it editable; the link leaves the address bar.
  await viewer.locator('.shared-banner').getByRole('button', { name: 'Save a copy' }).click();
  await expect(viewer.locator('.shared-banner')).toHaveCount(0);
  expect(new URL(viewer.url()).hash).toBe('');
  await viewer.locator('.sheet-name').fill('My copy');
  await viewer.locator('.sheet-name').press('Enter');
  await viewer.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(viewer.locator('.recent-row')).toHaveCount(1);
  expect(viewerErrors).toEqual([]);
  await other.close();
  expect(errors).toEqual([]);
});

test('a damaged share link says so and opens the start screen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/app/#share=1.notaproject');
  await expect(page.getByText('This share link is damaged or was cut short.', { exact: false })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  expect(errors).toEqual([]);
});
