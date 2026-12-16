import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('the start screen switches language and remembers it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await page.goto('/app/');
  await page.locator('.welcome-kinds').getByLabel('Language').selectOption('de');
  await expect(page.getByRole('heading', { name: 'Willkommen bei LDGraph' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('heading', { name: 'Neues Projekt' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Willkommen bei LDGraph' })).toBeVisible();
  await page.locator('.welcome-kinds').getByLabel('Sprache').selectOption('ja');
  await expect(page.getByRole('heading', { name: 'LDGraph へようこそ' })).toBeVisible();
  await page.locator('.welcome-kinds').getByLabel('言語').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Welcome to LDGraph' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the toolbar and navigator follow the language without moving the frame', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  const bar = await page.locator('.toolbar').boundingBox();
  await page.locator('.navigator').getByLabel('Language').selectOption('fr');
  await expect(page.locator('.toolbar').getByRole('button', { name: 'Fichier' })).toBeVisible();
  await expect(page.locator('.navigator').getByRole('button', { name: /Tableaux de données/ })).toBeVisible();
  await expect(page.locator('.toolbar').getByRole('button', { name: 'Analyser' })).toBeVisible();
  // Same toolbar height in every language, so nothing below it jumps.
  expect((await page.locator('.toolbar').boundingBox())?.height).toBe(bar?.height);
  await page.locator('.navigator').getByLabel('Langue').selectOption('zh');
  await expect(page.locator('.toolbar').getByRole('button', { name: '文件' })).toBeVisible();
  expect((await page.locator('.toolbar').boundingBox())?.height).toBe(bar?.height);
  await page.locator('.navigator').getByLabel('语言').selectOption('en');
  expect(errors).toEqual([]);
});

test.describe('on a first visit from a German browser', () => {
  test.use({ locale: 'de-DE' });
  test('the interface starts in German', async ({ page }) => {
    await page.goto('/app/');
    await expect(page.getByRole('heading', { name: 'Willkommen bei LDGraph' })).toBeVisible();
  });
});

test('help pages and data checks follow the language', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.navigator').getByLabel('Language').selectOption('es');
  await page.keyboard.press('F1');
  const help = page.locator('aside.help');
  await expect(help.getByRole('heading', { name: 'Empieza aquí' })).toBeVisible();
  await help.getByRole('button', { name: /Cómo se organiza LDGraph/ }).click();
  await expect(help.getByRole('heading', { name: 'Cómo se organiza LDGraph' })).toBeVisible();
  await help.getByRole('button', { name: /Toda la ayuda/ }).click();
  await help.getByLabel('Buscar en la ayuda').fill('prueba t');
  await expect(help.getByRole('button', { name: /^Prueba t/ }).first()).toBeVisible();
  await page.locator('.navigator').getByLabel('Idioma').selectOption('en');
  expect(errors).toEqual([]);
});

test('results follow the language, and the frame does not move', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.family-tabs').getByTitle('Analyze this table').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.an-item:not(.later)', { hasText: 'One-way ANOVA' }).first().click();
  await dialog.locator('.btn.primary').click();
  await expect(page.getByRole('tab', { name: 'ANOVA results' })).toBeVisible();
  const bar = await page.locator('.results-bar').boundingBox();
  await page.locator('.navigator').getByLabel('Language').selectOption('es');
  await expect(page.getByRole('tab', { name: 'Resultados del ANOVA' })).toBeVisible();
  await expect(page.locator('.results-summary')).toContainText('Las medias difieren significativamente');
  await expect(page.locator('.results-sheet')).toContainText('Resumen del valor P');
  await expect(page.getByRole('button', { name: 'Cambiar parámetros' })).toBeVisible();
  expect((await page.locator('.results-bar').boundingBox())?.height).toBe(bar?.height);
  await page.getByRole('tab', { name: 'Comparaciones múltiples' }).click();
  await expect(page.locator('.results-sheet')).toContainText('Prueba de comparaciones múltiples de Tukey');
  await page.locator('.navigator').getByLabel('Idioma').selectOption('en');
  await expect(page.getByRole('tab', { name: 'Multiple comparisons' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('menus and dialogs follow the language', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.navigator').getByLabel('Language').selectOption('de');
  // Right-click menu on a data cell.
  await page.locator('td[data-c="0"][data-r="0"]').first().click({ button: 'right' });
  const menu = page.getByRole('menu').first();
  await expect(menu.getByRole('menuitem', { name: /^Kopieren/ })).toBeVisible();
  await page.keyboard.press('Escape');
  // Go to box.
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Zu einem Blatt oder Befehl springen' })).toBeVisible();
  await expect(page.getByText('Neue Datentabelle…')).toBeVisible();
  await page.keyboard.press('Escape');
  // Shortcut sheet.
  await page.keyboard.press('Control+/');
  await expect(page.getByRole('heading', { name: 'Tastenkürzel' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.navigator').getByLabel('Sprache').selectOption('en');
  expect(errors).toEqual([]);
});

test('the Analyze dialog follows the language', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.navigator').getByLabel('Language').selectOption('de');
  await page.locator('.toolbar').getByRole('button', { name: 'Analysieren', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Spaltenanalysen' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Analyse ausführen' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Hilf mir bei der Wahl' }).click();
  await expect(dialog.getByText('Unterscheiden sich die Gruppen voneinander?')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.navigator').getByLabel('Sprache').selectOption('en');
  expect(errors).toEqual([]);
});

test('the Format panel and layouts follow the language', async ({ page }) => {
  const errors = watchErrors(page);
  await openSample(page, 'Column', 'Plant growth');
  await page.locator('.family-tabs').getByTitle('Make another graph of this table').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create graph' }).click();
  await page.locator('.navigator').getByLabel('Language').selectOption('de');
  await expect(page.getByRole('checkbox', { name: 'Y-Achse bei null beginnen' })).toBeVisible();
  await page.locator('.navigator').getByRole('button', { name: 'Neues Layout' }).first().click();
  await expect(page.getByLabel('Panelraster')).toBeVisible();
  await page.locator('.navigator').getByLabel('Sprache').selectOption('en');
  expect(errors).toEqual([]);
});
