import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openSample, watchErrors } from './helpers';

const DIR = 'tests/fixtures/share-links';
const local = (u: string) => u.replace(/^https?:\/\/[^/]+/, 'http://localhost:4173');

test('a locked link asks for its passphrase, then opens view only', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  const hash = readFileSync(`${DIR}/v0.89.0-locked.link`, 'utf8').trim();
  await page.goto('/app/' + hash);
  const dialog = page.getByRole('dialog', { name: 'Open a locked project' });
  await expect(dialog).toBeVisible();
  // The sealed link leaves the address bar once read.
  expect(new URL(page.url()).hash).toBe('');
  await dialog.getByLabel('Passphrase').fill('wrong one');
  await dialog.getByRole('button', { name: 'Unlock' }).click();
  await expect(dialog.getByRole('alert')).toContainText("doesn't open this link");
  await dialog.getByLabel('Passphrase').fill('correct horse battery staple');
  await dialog.getByLabel('Passphrase').press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.shared-banner')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a split link waits for its other pieces, in any order', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  const links = readFileSync(`${DIR}/v0.89.0-split.links`, 'utf8').trim().split('\n');
  await page.goto(local(links[0]));
  const dialog = page.getByRole('dialog', { name: `This project comes in ${links.length} links` });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.link-slots li.got')).toHaveCount(1);
  // The next piece arrives by opening its link in the same browser.
  await page.goto(local(links[1]));
  await expect(dialog.locator('.link-slots li.got')).toHaveCount(2);
  // The rest are pasted.
  await dialog.getByLabel('Paste the other links here').fill(links.slice(2).join('\n'));
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.shared-banner')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Share can lock a link and split a long one', async ({ page, context }) => {
  const errors = watchErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSample(page, 'Column', 'Plant growth');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this project' });
  await dialog.getByLabel('Lock with a passphrase').check();
  await expect(dialog.getByRole('textbox', { name: 'Share link' })).toHaveValue('Type a passphrase to make the link');
  await dialog.getByRole('textbox', { name: 'Passphrase' }).fill('plants 42');
  await expect(dialog.getByRole('textbox', { name: 'Share link' })).toHaveValue(/#sharelock=1\./);
  // Another letter keeps the last link on screen (dimmed) while the new one is sealed, so nothing jumps.
  await dialog.getByRole('textbox', { name: 'Passphrase' }).press('!');
  await expect(dialog.getByRole('textbox', { name: 'Share link' })).toHaveValue(/#sharelock=1\./);
  await expect(dialog.getByRole('button', { name: 'Locking…' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  const locked = await dialog.getByRole('textbox', { name: 'Share link' }).inputValue();
  // A short project fits one link, so there is nothing to split.
  if (locked.length <= 2000) await expect(dialog.locator('.share-split')).toHaveCount(0);
  else {
    await dialog.getByLabel(/Links that fit a text message/).check();
    await expect(dialog.locator('.share-parts li').first()).toBeVisible();
    await dialog.getByRole('button', { name: /Copy all \d+ links/ }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('#sharepart=1.');
  }
  expect(errors).toEqual([]);
});

test('sheet tabs and project tiles can be hidden', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  const tiles = page.locator('.nav-tiles');
  await expect(tiles.locator('.tile.on')).toContainText('1 table, 1 graph');
  await expect(page.locator('.family-tab:not(.add)').first()).toBeVisible();
  await page.locator('.family-tab:not(.add)').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide sheet tabs' }).click();
  await expect(page.locator('.family-tab:not(.add)')).toHaveCount(0);
  // Analyze and New graph stay.
  await expect(page.locator('.family-tab.analyze')).toBeVisible();
  await page.reload();
  await expect(page.locator('.family-tab:not(.add)')).toHaveCount(0);
  await tiles.locator('h2').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide project tiles' }).click();
  await expect(page.locator('.nav-tiles')).toHaveCount(0);
  expect(errors).toEqual([]);
});
