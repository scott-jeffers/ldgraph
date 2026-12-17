import { expect, test } from '@playwright/test';
import { formatTab, openExample, watchErrors } from './helpers';

test('quick bar on right-click, full Format dialog on double-click, and templates', async ({ page }) => {
  const errors = watchErrors(page);
  await openExample(page, 'Exponential decay');
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  const svg = page.locator('main svg[role="img"]').first();
  const point = svg.locator('[data-el="point"]').nth(4);

  // Right-click: the quick bar sits over the menu and applies at once, menu still open.
  await point.click({ button: 'right', force: true });
  const bar = page.getByRole('toolbar', { name: 'Quick format' });
  await expect(bar).toBeVisible();
  const before = await point.getAttribute('fill');
  await bar.getByRole('group', { name: 'Color' }).getByRole('button').nth(3).click();
  await expect(page.getByRole('menu').first()).toBeVisible();
  await expect.poll(() => svg.locator('[data-el="point"]').nth(4).getAttribute('fill')).not.toBe(before);
  await page.screenshot({ path: 'test-results/quick-bar.png' });
  await page.keyboard.press('Escape');

  // Double-click: the full dialog; Cancel puts everything back, with nothing to undo.
  const colored = await svg.locator('[data-el="point"]').nth(4).getAttribute('fill');
  await svg.locator('[data-el="point"]').nth(4).dblclick({ force: true });
  const dlg = page.getByRole('dialog', { name: /^Format / });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('combobox', { name: 'Line thickness' }).selectOption('3');
  await page.screenshot({ path: 'test-results/format-dialog.png' });
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(svg.locator('[data-el="point"]').nth(4)).toHaveAttribute('fill', colored!);

  // Format panel tabs.
  await formatTab(page, 'Analysis');
  await expect(page.locator('.format legend', { hasText: 'Fitted curve' })).toBeVisible();
  await formatTab(page, 'Graph');
  await page.getByRole('button', { name: 'Use a template…' }).click();
  const tpl = page.getByRole('dialog', { name: 'Use a template' });
  await expect(tpl.getByRole('checkbox', { name: 'Titles' })).not.toBeChecked();
  await tpl.getByRole('button', { name: /Save this graph’s look/ }).click();
  await tpl.getByRole('textbox', { name: 'Template name' }).fill('Decay look');
  await tpl.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(tpl.getByRole('radio', { name: 'Decay look' })).toBeChecked();
  await page.screenshot({ path: 'test-results/template.png' });
  await tpl.getByRole('button', { name: 'Apply to this graph' }).click();
  await expect(tpl).toHaveCount(0);
  expect(errors).toEqual([]);
});
