import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { exerciseTable, openSample, watchErrors } from './helpers';

// Automated accessibility audit (axe-core, WCAG 2.1 A and AA rules) on each main screen.
// Serious and critical findings fail the test.
async function audit(page: Page, where: string) {
  // Let entrance fades finish, or axe measures half-transparent text.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join('\n  ')}`);
  expect.soft(report, `${where}\n${report.join('\n')}`).toEqual([]);
}

test('start screen', async ({ page }) => {
  await page.goto('/app/');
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

// Every Look must pass on the main screens, not only the default.
for (const look of ['Notebook', 'Fluorescence (dark)', 'Bench classic']) {
  test(`table, results and graph in the ${look} look`, async ({ page }) => {
    await openSample(page, 'Column', 'Plant growth');
    await page.getByRole('combobox', { name: 'Look' }).selectOption({ label: look });
    await audit(page, `${look}: data table`);
    await page.locator('.family-tabs').getByTitle('Analyze this table').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Run analysis' }).click();
    await audit(page, `${look}: results`);
    await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
    await audit(page, `${look}: graph`);
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await audit(page, `${look}: start screen`);
  });
}

test('layout screen', async ({ page }) => {
  await openSample(page, 'Column', 'Plant growth');
  await page.getByRole('button', { name: 'New layout' }).click();
  await audit(page, 'layout');
});

test('documentation site', async ({ page }) => {
  await page.goto('/docs/index.html');
  await expect(page.getByRole('heading', { level: 1, name: 'LDGraph documentation' })).toBeVisible();
  await audit(page, 'docs home');
  await page.goto('/docs/analysis-ttest.html');
  await audit(page, 'docs topic');
  await page.goto('/docs/shortcuts.html');
  await audit(page, 'docs shortcuts');
});

test('landing page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Scientific graphs');
  await audit(page, 'landing page');
});
