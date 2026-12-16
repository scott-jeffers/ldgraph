import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { exerciseTable, openSample, watchErrors } from './helpers';

// Automated accessibility audit (axe-core, WCAG 2.1 A and AA rules) on each main screen.
// Serious and critical findings fail the test.
async function audit(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join('\n  ')}`);
  expect.soft(report, `${where}\n${report.join('\n')}`).toEqual([]);
}

test('start screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.welcome-kinds')).toBeVisible();
  await audit(page, 'start screen');
});

test('table, results and graph', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await audit(page, 'data table');
  await page.locator('.family-tabs').getByTitle('Analyze this table').click();
  await audit(page, 'Analyze window');
  await page.getByRole('dialog').getByRole('button', { name: 'Run analysis' }).click();
  await audit(page, 'results');
  await page.locator('.family-tabs [title^="Graph:"]').first().click().catch(() => {});
  await exerciseTable(page, errors);
  await page.locator('.family-tabs [title^="Graph:"]').first().click();
  await audit(page, 'graph');
});
