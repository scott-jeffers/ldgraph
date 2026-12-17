import { expect, test } from '@playwright/test';
import { openSample, watchErrors, formatTab } from './helpers';

const CASES = [
  { kind: 'Column', sample: 'Plant growth', type: 'Horizontal bars', desc: /Horizontal bar graph/ },
  { kind: 'Grouped', sample: 'Tooth growth', type: 'Heatmap', desc: /Heatmap/ },
  { kind: 'Multiple variables', sample: 'Iris flowers', type: 'Bubble plot', desc: /Bubble plot/ },
  { kind: 'XY', sample: 'Bacterial growth', type: 'Area', desc: /XY area graph/ },
];

for (const c of CASES)
  test(`new graph type: ${c.type}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openSample(page, c.kind, c.sample);
    await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: new RegExp(`^${c.type}`) }).click();
    await dialog.getByRole('button', { name: 'Create graph' }).click();
    const svg = page.locator('main svg[role="img"]').first();
    await expect(svg).toBeVisible();
    await expect(svg.locator('desc')).toHaveText(c.desc);
    await expect(svg.locator('[data-el="series"]').first()).toBeAttached();
    expect(errors).toEqual([]);
  });

test('volcano plot explains what it needs and offers its variable pickers', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Multiple variables', 'Iris flowers');
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Volcano plot/ }).click();
  await dialog.getByRole('button', { name: 'Create graph' }).click();
  // Iris has no P values, so the graph says what it needs instead of drawing nonsense.
  await expect(page.locator('main svg[role="img"]').first()).toContainText('P values');
  await formatTab(page, 'Data');
  await expect(page.getByRole('combobox', { name: 'P value' })).toBeVisible();
  expect(errors).toEqual([]);
});
