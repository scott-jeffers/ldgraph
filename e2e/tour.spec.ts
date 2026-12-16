import { expect, test } from '@playwright/test';

test('first-run tour is offered once, walks four steps and can be replayed from Help', async ({ page }) => {
  await page.goto('/app/');
  await page.getByRole('button', { name: /Browse \d+ example data sets/ }).click();
  await page.getByRole('dialog').getByRole('option').first().click();
  await page.getByRole('button', { name: 'Open example' }).click();
  await expect(page.locator('.family-tabs')).toBeVisible();

  const offer = page.getByRole('dialog', { name: 'Take the tour' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Take the tour' }).click();
  for (const title of ['Your data', 'Ask a question of the data', 'Graph it']) {
    await expect(page.getByRole('dialog', { name: new RegExp(title) })).toBeVisible();
    await page.locator('.tour').getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('dialog', { name: /Everything in one place/ })).toBeVisible();
  await page.locator('.tour').getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.tour')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.family-tabs')).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.getByRole('dialog', { name: 'Take the tour' })).toHaveCount(0);

  await page.keyboard.press('F1');
  await page.getByRole('complementary', { name: 'Help' }).getByRole('button', { name: /^How LDGraph is organized/ }).click();
  await page.getByRole('button', { name: 'Take the four-step tour' }).click();
  await expect(page.getByRole('dialog', { name: /Your data/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tour')).toHaveCount(0);
});
