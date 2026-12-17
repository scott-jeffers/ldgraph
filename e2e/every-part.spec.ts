import { expect, test } from '@playwright/test';
import { openExample, watchErrors, formatTab } from './helpers';

const shots = process.env.SHOTS;

test('a difference plot comes apart: row label, interval and values are picked, dragged and right-clicked on their own', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Body temperature by sex');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  await formatTab(page, 'Analysis');
  await page.locator('[data-section="significance"]').getByRole('button', { name: /Run Unpaired t test and add brackets/ }).click();
  await page.locator('.family-tabs [title^="Results:"]').first().click();
  await page.locator('[data-graph-results]').click();
  await page.getByRole('menuitem', { name: /Difference with its 95% CI/ }).click();
  const svg = page.locator('main svg[role="img"]').first();
  const labels = svg.locator('[data-el="row-labels"]');
  const values = svg.locator('[data-el="values"]');
  await expect(labels).toContainText('female − male');
  // The row's own group holds the mark and interval only.
  await expect(svg.locator('[data-el="series"] text')).toHaveCount(0);

  // Hovering each part names it on its own.
  const z = page.locator('.graph-zoom');
  await values.hover();
  await expect(z.locator('.sel-frame.hover .sel-tag')).toContainText('Values');
  await svg.locator('[data-el="point"]').first().hover({ force: true });
  await expect(z.locator('.sel-frame.hover .sel-tag')).toContainText('female − male');
  if (shots) await page.screenshot({ path: `${shots}/1-hover-point.png` });

  // Drag the row labels sideways; they move along their row only.
  const lb = (await labels.boundingBox())!;
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  await page.mouse.down();
  await page.mouse.move(lb.x + lb.width / 2 + 30, lb.y + lb.height / 2 + 20, { steps: 6 });
  await page.mouse.up();
  await expect(labels).toHaveAttribute('transform', /translate\([1-9][\d.]*,0(\.00)?\)/);
  if (shots) await page.screenshot({ path: `${shots}/2-moved-labels.png` });

  // The values column has its own menu, with a way back and a way to hide it.
  await values.click({ button: 'right' });
  if (shots) await page.screenshot({ path: `${shots}/3-values-menu.png` });
  await page.getByRole('menuitem', { name: 'Hide the values' }).click();
  await expect(values).toHaveCount(0);

  await labels.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Put the row labels back in place' }).click();
  await expect(labels).not.toHaveAttribute('transform', /translate/);
  expect(errors).toEqual([]);
});
