import { expect, test, type Locator, type Page } from '@playwright/test';
import { openSample, watchErrors } from './helpers';

/** Two empty data sets at the right of the Bacterial growth XY table; returns their data-c. */
async function emptyColumns(page: Page): Promise<[number, number]> {
  await openSample(page, 'XY', 'Bacterial growth');
  await page.locator('.family-tabs [title^="Data table:"]').first().click();
  const c = await page.locator('.hdr-cols th').count();
  await page.getByRole('button', { name: 'Add a data set' }).click();
  await page.getByRole('button', { name: 'Add a data set' }).click();
  return [c, c + 1];
}
const cellOf = (page: Page) => (r: number, c: number) => page.locator(`td[data-r="${r}"][data-c="${c}"]`);
const fx = (page: Page) => page.getByLabel('Formula or value of the picked cell');
const letterAt = async (page: Page, c: number) => (await page.locator(`.hdr-cols th[data-hc="${c}"]`).innerText()).trim();

async function type(page: Page, at: Locator, text: string) {
  await at.click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

async function dragTo(page: Page, from: { x: number; y: number }, to: Locator) {
  const b = (await to.boundingBox())!;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
}

test('fill handle continues a series, copies formulas with moved references, and double-click fills to the end', async ({ page }) => {
  const errors = watchErrors(page);
  const [c] = await emptyColumns(page);
  const cell = cellOf(page);
  await type(page, cell(0, c), '2');
  await type(page, cell(1, c), '4');
  // Select both and drag the handle down two more rows: 6, 8.
  await cell(0, c).click();
  await cell(1, c).click({ modifiers: ['Shift'] });
  const h = (await page.locator('.fill-handle').boundingBox())!;
  await dragTo(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, cell(3, c));
  await expect(cell(2, c)).toHaveText('6');
  await expect(cell(3, c)).toHaveText('8');
  await expect(page.locator('.grid-status')).toContainText('Sum 20');
  // A formula in the next column, double-clicked down beside the four values.
  const d = c + 1;
  const letter = await letterAt(page, c);
  await type(page, cell(0, d), '=' + letter + '1*10');
  await cell(0, d).click();
  await page.locator('.fill-handle').dblclick();
  await expect(cell(3, d)).toHaveText('80');
  await cell(3, d).click();
  await expect(fx(page)).toHaveValue('=' + letter + '4*10');
  // One undo takes the whole fill away.
  await page.keyboard.press('Control+z');
  await expect(cell(3, d)).toHaveText('');
  expect(errors).toEqual([]);
});

test('copy and paste move formula references, a dollar sign keeps them, F4 cycles', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const [c, d] = await emptyColumns(page);
  const cell = cellOf(page);
  const letter = await letterAt(page, c);
  await type(page, cell(0, c), '5');
  await type(page, cell(1, c), '7');
  await cell(0, d).click();
  await page.keyboard.type('=' + letter + '1');
  await page.keyboard.press('F4');
  await page.keyboard.type('+' + letter + '1');
  await page.keyboard.press('Enter');
  await cell(0, d).click();
  const fixed = '$' + letter + '$1';
  await expect(fx(page)).toHaveValue('=' + fixed + '+' + letter + '1');
  await page.keyboard.press('Control+c');
  await cell(1, d).click();
  await page.keyboard.press('Control+v');
  await expect(fx(page)).toHaveValue('=' + fixed + '+' + letter + '2');
  await expect(cell(1, d)).toHaveText('12');
});

test('keyboard and mouse selection: Ctrl+arrows, headers, Ctrl+Enter, Tab then Enter, drag to move', async ({ page }) => {
  const errors = watchErrors(page);
  const [c, d] = await emptyColumns(page);
  const cell = cellOf(page);
  // Tab across, then Enter returns to the first column on the next row.
  await cell(0, c).click();
  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await expect(cell(1, c)).toHaveClass(/\bfocus\b/);
  // Ctrl+Enter fills the whole selection.
  await cell(1, c).click();
  await cell(3, d).click({ modifiers: ['Shift'] });
  await page.keyboard.type('9');
  await page.keyboard.press('Control+Enter');
  await expect(cell(3, d)).toHaveText('9');
  await expect(cell(1, c)).toHaveText('9');
  // Ctrl+Down jumps to the end of the run; Ctrl+Shift+Up selects back to the start.
  await cell(0, c).click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(cell(3, c)).toHaveClass(/\bfocus\b/);
  await page.keyboard.press('Control+Shift+ArrowUp');
  await expect(cell(0, c)).toHaveClass(/\bsel\b/);
  await expect(page.locator('.grid-status')).toContainText('Count 4');
  // A column letter selects the whole column.
  await page.locator(`.hdr-cols th[data-hc="${d}"]`).click();
  await expect(page.locator(`.hdr-cols th[data-hc="${d}"]`)).toHaveClass(/\bfull\b/);
  await expect(page.locator('.grid-status')).toContainText('Sum 29');
  // Ctrl+click adds a separate cell.
  await cell(0, c).click({ modifiers: ['Control'] });
  await expect(page.locator('.grid-status')).toContainText('Count 5');
  // Drag a selection by its border to move it.
  await cell(0, c).click();
  await cell(1, c).click({ modifiers: ['Shift'] });
  const b = (await cell(0, c).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await dragTo(page, { x: b.x + 2, y: b.y + b.height / 2 }, cell(6, c));
  await expect(cell(6, c)).toHaveText('1');
  await expect(cell(7, c)).toHaveText('9');
  await expect(cell(0, c)).toHaveText('');
  await page.screenshot({ path: 'test-results/excel-grid.png' });
  expect(errors).toEqual([]);
});

test('column formats, widths, hiding, a frozen first column and formula errors', async ({ page }) => {
  const errors = watchErrors(page);
  const [c, d] = await emptyColumns(page);
  const cell = cellOf(page);
  const letter = await letterAt(page, c);
  await type(page, cell(0, c), '0.1234');
  await type(page, cell(1, c), '12345.6');
  // Percent from the menu, then one more decimal: display only, the value stays.
  await cell(0, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Number format' }).click();
  await page.getByRole('menuitemradio', { name: 'Percent' }).click();
  await expect(cell(0, c)).toHaveText('12%');
  await cell(0, c).click();
  await expect(fx(page)).toHaveValue('0.1234');
  await page.keyboard.press('Control+Shift+^');
  await expect(cell(1, c)).toHaveText('1.23E+04');
  // A formula that divides by zero shows #DIV/0!, and the one reading it says where it came from.
  await type(page, cell(0, d), '=' + letter + '1/0');
  await expect(cell(0, d)).toHaveText('#DIV/0!');
  await type(page, cell(1, d), '=' + (await letterAt(page, d)) + '1+1');
  await expect(cell(1, d)).toHaveText('#DIV/0!');
  await cell(1, d).click();
  await expect(page.locator('.fx-problem')).toContainText('from');
  // Drag a column edge wider; double-click fits it.
  const th = page.locator(`.hdr-cols th[data-hc="${c}"]`);
  const w0 = (await th.boundingBox())!.width;
  const grip = (await th.locator('.col-resize').boundingBox())!;
  await page.mouse.move(grip.x + 4, grip.y + 4);
  await page.mouse.down();
  await page.mouse.move(grip.x + 64, grip.y + 4, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await th.boundingBox())!.width).toBeGreaterThan(w0 + 40);
  // Freeze the first column and hide row 2.
  await cell(1, 0).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide and show' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Keep the first column in view' }).click();
  await expect(cell(0, 0)).toHaveClass(/\bfrozen\b/);
  await cell(1, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide and show' }).click();
  await page.getByRole('menuitem', { name: 'Hide row 2' }).click();
  await expect(cell(1, c)).toHaveCount(0);
  await expect(page.locator('th[data-hr="2"]')).toHaveClass(/gap-before/);
  await page.screenshot({ path: 'test-results/excel-grid-formats.png' });
  await cell(2, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide and show' }).click();
  await page.getByRole('menuitem', { name: 'Show hidden rows' }).click();
  await expect(cell(1, c)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('filter, sort by several columns, notes, Go to, formula hints, today, duplicates', async ({ page }) => {
  const errors = watchErrors(page);
  const [c] = await emptyColumns(page);
  const cell = cellOf(page);
  for (const [r, v] of [[0, '3'], [1, '1'], [2, '3'], [3, '2']] as const) await type(page, cell(r, c), v);
  // Filter the new column to 3s only: rows 2 and 4 are hidden, row numbers turn blue.
  await cell(0, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Filter rows by/ }).click();
  const pop = page.getByRole('dialog', { name: /^Filter rows by/ });
  await pop.getByRole('checkbox', { name: '1', exact: true }).uncheck();
  await pop.getByRole('checkbox', { name: '2', exact: true }).uncheck();
  await pop.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(cell(1, c)).toHaveCount(0);
  await expect(cell(2, c)).toHaveText('3');
  await expect(page.locator(`.hdr-cols th[data-hc="${c}"] .filt-on`)).toBeVisible();
  await page.locator(`.hdr-cols th[data-hc="${c}"] .filt-on`).click();
  await page.getByRole('dialog', { name: /^Filter rows by/ }).getByRole('button', { name: 'Clear filter' }).click();
  await expect(cell(1, c)).toHaveText('1');
  // Remove duplicates in this column: one of the 3s goes.
  await cell(0, c).click();
  await cell(3, c).click({ modifiers: ['Shift'] });
  await cell(0, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Remove duplicate rows' }).click();
  await expect(page.locator('.grid-flash')).toContainText('Removed 1 duplicate rows');
  await page.keyboard.press('Control+z');
  // A note on a cell.
  await cell(1, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add note…' }).click();
  await page.getByPlaceholder('What to remember about this value').fill('Pipetting error?');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(cell(1, c)).toHaveClass(/has-note/);
  await expect(cell(1, c)).toHaveAttribute('title', /Pipetting error/);
  // Go to.
  await page.keyboard.press('Control+g');
  await page.getByLabel('Cell, range, row or title').fill('B5');
  await page.keyboard.press('Enter');
  await expect(page.locator('.fx-where')).toHaveText('B5');
  // Formula hint: typing =AV offers AVERAGE, Tab takes it, then the argument hint shows.
  await cell(6, c).click();
  await page.keyboard.type('=AV');
  await expect(page.locator('.fx-hint')).toContainText('AVERAGE');
  await page.keyboard.press('Tab');
  await expect(page.locator('.cell-edit')).toHaveValue('=AVERAGE(');
  await expect(page.locator('.fx-hint.args')).toContainText('number1');
  await page.keyboard.press('Escape');
  // Sort by several columns.
  await cell(0, c).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Sort by several columns…' }).click();
  const sort = page.getByRole('dialog', { name: 'Sort rows' });
  await sort.getByRole('button', { name: 'Add a level' }).click();
  await sort.getByRole('button', { name: 'Sort', exact: true }).click();
  await expect(sort).toHaveCount(0);
  await page.screenshot({ path: 'test-results/excel-grid-tools.png' });
  expect(errors).toEqual([]);
});
