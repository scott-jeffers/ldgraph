import { expect, test, type Page } from '@playwright/test';
import { EXAMPLES } from '../src/examples';

export { EXAMPLES };

/** Collects uncaught errors and console errors so a test can fail on them. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Opens a bundled example as a new project from the start screen. */
/** The first-run tour offer would sit over the page; tests mark it as seen. */
async function skipTour(page: Page) {
  await page.addInitScript(() => {
    // Sandboxed frames (the report preview) have no storage; init scripts run there too.
    try {
      localStorage.setItem('ldgraph.tour', 'seen');
    } catch {
      /* not this frame */
    }
  });
}

export async function openExample(page: Page, title: string): Promise<void> {
  await skipTour(page);
  await page.goto('/app/');
  await page.getByRole('button', { name: /Browse \d+ example data sets/ }).click();
  await page.getByRole('option', { name: title, exact: true }).click();
  const open = page.getByRole('button', { name: 'Open example' });
  await expect(open).toBeEnabled();
  await open.click();
  await expect(page.locator('.family-tabs')).toBeVisible();
  // Examples made for the graph builder open it; close it so the table is free.
  if (EXAMPLES.find((e) => e.title === title)?.builder) {
    const builder = page.getByRole('dialog', { name: /^Graph builder/ });
    await expect(builder).toBeVisible();
    await builder.getByRole('button', { name: 'Cancel' }).click();
  }
}

/** Starts a new project from the start screen with one of the built-in sample tables. */
export async function openSample(page: Page, kindName: string, sampleName: string): Promise<void> {
  await skipTour(page);
  await page.goto('/app/');
  await page.locator('.welcome-kinds').getByRole('button', { name: new RegExp(`^${kindName}\\b`) }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('option', { name: kindName, exact: true }).click();
  const esc = sampleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await dialog.locator('label.radio').filter({ hasText: new RegExp(`^Sample data: ${esc}(?!,)`) }).locator('input').check();
  await dialog.getByRole('button', { name: 'Create table' }).click();
  await expect(page.locator('.family-tabs')).toBeVisible();
}

/** Back to the data table of the current family. */
export async function toTable(page: Page): Promise<void> {
  await page.locator('.family-tabs [title^="Data table:"]').first().click();
}

/**
 * On the open data table: preview every graph style and make a graph, then run every
 * analysis the Analyze window offers. An analysis may say it can't run on this data
 * (for example, it needs exactly two groups): that's a message, not a failure. Any
 * uncaught error or console error fails the test.
 */
export async function exerciseTable(page: Page, errors: string[]): Promise<void> {
  const tabs = page.locator('.family-tabs');
  await tabs.getByTitle('Make another graph of this table').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('svg[role="img"]').first()).toBeVisible();
  expect(errors, 'graph previews').toEqual([]);
  await dialog.getByRole('button', { name: 'Create graph' }).click();
  await expect(page.locator('main svg[role="img"]').first()).toBeVisible();
  expect(errors, 'graph').toEqual([]);

  await toTable(page);
  await tabs.getByTitle('Analyze this table').click();
  const names = await page.locator('.an-item:not(.later)').allTextContents();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(names.length).toBeGreaterThan(0);

  const outcomes: string[] = [];
  for (const name of names) {
    await toTable(page);
    await tabs.getByTitle('Analyze this table').click();
    await dialog.locator('.an-item:not(.later)', { hasText: name }).first().click();
    const run = dialog.locator('.btn.primary');
    if (!(await run.isEnabled())) {
      outcomes.push(`${name}: needs other data sets`);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      continue;
    }
    await run.click();
    await expect(dialog).toHaveCount(0);
    outcomes.push(`${name}: ${(await page.locator('.results-error').count()) ? 'says it cannot run' : 'ran'}`);
    expect(errors, `after ${name}`).toEqual([]);
  }
  test.info().annotations.push({ type: 'analyses', description: outcomes.join('; ') });
}

/** Shows one tab of the graph's Format panel: Data, Graph or Analysis. */
export async function formatTab(page: Page, name: 'Data' | 'Graph' | 'Analysis'): Promise<void> {
  await page.locator('.fmt-tabs').getByRole('tab', { name, exact: true }).click();
}
