import { expect, test } from '@playwright/test';
import { formatTab, openExample, watchErrors } from './helpers';

test('right-click text for bold, italic and color; Format panel styles each kind of text', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const yTitle = () => svg.locator('text[data-el="axis-x"]').first();

  await yTitle().click({ button: 'right', force: true });
  const bar = page.getByRole('toolbar', { name: 'Quick format' });
  await expect(bar).toBeVisible();
  await bar.getByRole('group', { name: 'Style' }).getByRole('button', { name: 'Italic' }).click();
  await expect.poll(() => yTitle().getAttribute('font-style')).toBe('italic');
  await bar.getByRole('group', { name: 'Text color' }).getByRole('button').nth(2).click();
  await expect.poll(() => yTitle().getAttribute('fill')).toMatch(/^#[0-9a-f]{6}$/i);
  await page.screenshot({ path: 'test-results/text-look-bar.png' });
  await page.keyboard.press('Escape');

  await formatTab(page, 'Graph');
  const looks = page.getByRole('group', { name: 'Look of each kind of text' });
  await looks.scrollIntoViewIfNeeded();
  await looks.getByRole('button', { name: 'Bold Tick labels' }).click();
  await expect(svg.locator('[data-el="axis-y"]').first()).toHaveAttribute('font-weight', '700');
  await expect(looks.getByRole('button', { name: 'Italic X axis title' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/text-look-panel.png' });
  expect(errors).toEqual([]);
});

test('axis look: gridlines, frame and ticks from the Format panel and the axis menu', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  await formatTab(page, 'Graph');
  const box = page.locator('[data-section="axis-look"]');
  await box.scrollIntoViewIfNeeded();
  await box.getByRole('checkbox', { name: 'Gridlines across the plot' }).check();
  await expect(svg.locator('[data-grid="y"]').first()).toBeAttached();
  await box.getByRole('radio', { name: 'In' }).click();
  await box.getByRole('combobox', { name: 'Axis thickness' }).selectOption('2');
  await page.screenshot({ path: 'test-results/axis-look-panel.png' });

  await svg.locator('[data-el="axis-y"]').first().click({ button: 'right', force: true });
  await page.getByRole('menuitem', { name: 'Axis look' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Frame round the plot' }).click();
  await expect(svg.locator('[data-frame]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
