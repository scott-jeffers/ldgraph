import { expect, test } from '@playwright/test';
import { EXAMPLES, watchErrors } from './helpers';

test('the examples card opens a gallery that filters by table type and words', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await page.goto('/app/');
  await page.getByRole('button', { name: new RegExp(`Browse ${EXAMPLES.length} example data sets`) }).click();
  const list = page.getByRole('listbox', { name: 'Examples' });
  await expect(list.getByRole('option')).toHaveCount(EXAMPLES.length);
  const survival = EXAMPLES.filter((e) => e.kind === 'survival').length;
  await page.getByRole('button', { name: new RegExp(`^Survival ${survival}$`) }).click();
  await expect(list.getByRole('option')).toHaveCount(survival);
  // The picked example follows the filter.
  await expect(list.getByRole('option', { selected: true })).toHaveCount(1);
  await page.getByRole('button', { name: new RegExp(`^All ${EXAMPLES.length}$`) }).click();
  await page.getByRole('searchbox', { name: 'Search the examples' }).fill('mendel peas');
  await expect(list.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: "Mendel's peas" })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search the examples' }).fill('zzzz');
  await expect(page.getByText('No example matches.')).toBeVisible();
  expect(errors).toEqual([]);
});
