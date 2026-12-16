import { expect, test } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

test('the start screen switches language and remembers it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await page.goto('/');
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
    await page.goto('/');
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
