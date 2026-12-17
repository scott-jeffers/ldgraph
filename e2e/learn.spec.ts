import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('ldgraph.tour', 'seen');
    } catch {
      /* sandboxed frame */
    }
  });
});

// A walkthrough waits for each action, rings the control, and offers a way back when you leave.
test('fit-a-curve walkthrough waits for each step and recovers a closed dialog', async ({ page }) => {
  await page.goto('/app/');
  await page.getByRole('button', { name: /Learn by doing, with walkthroughs/ }).click();
  const learn = page.getByRole('region', { name: 'Learn' });
  await learn.getByRole('button', { name: /Fit a curve to your data/ }).click();
  await expect(learn.getByText('Step 1 of 5')).toBeVisible();
  await learn.getByRole('button', { name: 'Use the sample data' }).click();

  // Step 2 waits for Analyze, ringing it.
  await expect(learn.getByText('Step 2 of 5')).toBeVisible();
  await expect(page.locator('.learn-ring')).toBeVisible();
  await page.locator('[data-learn="analyze"]').click();
  await expect(learn.getByText('Step 3 of 5')).toBeVisible();

  // Close the dialog early: the banner says so and reopens it.
  await page.keyboard.press('Escape');
  const banner = page.getByRole('alert').filter({ hasText: 'You closed the Analyze window' });
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Reopen it for me' }).click();
  await expect(banner).toHaveCount(0);
  // Reopened with the curve fit already picked, so step 3 is done by itself.
  await expect(learn.getByText('Step 4 of 5')).toBeVisible();
  await page.locator('[data-learn="run-analysis"]').click();
  await expect(learn.getByText('Step 5 of 5')).toBeVisible();
  await learn.getByRole('button', { name: 'Show me the graph' }).click();
  await expect(learn.getByText("Done. That's the whole walkthrough.")).toBeVisible();
  await learn.getByRole('button', { name: 'More walkthroughs' }).click();
  await expect(learn.getByRole('button', { name: /Fit a curve to your data/ })).toContainText('✓');
});

test('first-run offer leads to the walkthroughs', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('ldgraph.tour');
    } catch {
      /* sandboxed frame */
    }
  });
  await page.goto('/app/');
  await page.getByRole('button', { name: /Browse \d+ example data sets/ }).click();
  await page.getByRole('dialog').getByRole('option').first().click();
  await page.getByRole('button', { name: 'Open example' }).click();
  const offer = page.getByRole('dialog', { name: 'Take the tour' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Show walkthroughs' }).click();
  await expect(page.getByRole('region', { name: 'Learn' }).getByRole('button', { name: /Make your first graph/ })).toBeVisible();
});
