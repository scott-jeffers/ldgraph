import { expect, test } from '@playwright/test';
import { openExample, watchErrors, formatTab } from './helpers';

const TYPES = [
  { type: 'Scatterplot matrix', desc: /Scatterplot matrix/ },
  { type: 'Parallel coordinates', desc: /Parallel coordinates/ },
  { type: 'Cell plot', desc: /Cell plot/ },
  { type: 'Ternary plot', desc: /Ternary plot/ },
  { type: '3D scatter', desc: /3D scatter/ },
  { type: 'Contour plot', desc: /Contour plot/ },
  { type: 'Map', desc: /Map/ },
];

for (const c of TYPES)
  test(`many-variable graph: ${c.type}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openExample(page, 'State test scores (synthetic)');
    await page.locator('.navigator').getByText('State test scores (synthetic)', { exact: true }).first().click();
    await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: new RegExp(`^${c.type}`) }).click();
    await dialog.getByRole('button', { name: 'Create graph' }).click();
    const svg = page.locator('main svg[role="img"]').first();
    await expect(svg).toBeVisible();
    await expect(svg.locator('desc')).toHaveText(c.desc);
    await expect(svg.locator('[data-el="series"] [data-el="point"]').first()).toBeAttached();
    await formatTab(page, 'Data');
    await expect(page.locator('fieldset[data-learn="multi-vars"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

test('map shades states and changes with the value picked', async ({ page }) => {
  await openExample(page, 'State test scores (synthetic)');
  await page.locator('.navigator').getByText('State test scores (synthetic)', { exact: true }).first().click();
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Map/ }).click();
  await dialog.getByRole('button', { name: 'Create graph' }).click();
  const svg = page.locator('main svg[role="img"]').first();
  await expect(svg.locator('path[data-el="point"]').first()).toBeAttached();
  await expect(svg.locator('title', { hasText: /^Texas: / })).toHaveCount(1);
  await formatTab(page, 'Data');
  await page.getByRole('combobox', { name: 'Shade by' }).selectOption({ label: 'Math score' });
  await expect(svg.locator('[data-el="legend"]')).toContainText('Math score');
});

test('bubble plot plays through time and keeps the time where it stops', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'State test scores (synthetic)');
  await page.locator('.navigator').getByText('State test scores (synthetic)', { exact: true }).first().click();
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Bubble plot/ }).click();
  await dialog.getByRole('button', { name: 'Create graph' }).click();
  await formatTab(page, 'Data');
  await page.getByRole('combobox', { name: 'Play through' }).selectOption({ label: 'Year' });
  const player = page.getByRole('group', { name: 'Play through time' });
  await expect(player).toBeVisible();
  const svg = page.locator('main svg[role="img"]').first();
  const first = await player.locator('output').textContent();
  await expect(svg.locator('[data-el="time"]')).toHaveText(first!);
  await player.getByRole('button', { name: 'Next time' }).click();
  await expect(player.locator('output')).not.toHaveText(first!);
  const second = await player.locator('output').textContent();
  await expect(svg.locator('[data-el="time"]')).toHaveText(second!);
  await player.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.waitForTimeout(900);
  await player.getByRole('button', { name: 'Pause' }).click();
  const stopped = await player.locator('output').textContent();
  expect(Number(stopped)).toBeGreaterThan(Number(second));
  await expect(svg.locator('[data-el="time"]')).toHaveText(stopped!);
  expect(errors).toEqual([]);
});
