import { expect, test } from '@playwright/test';
import { openExample, watchErrors } from './helpers';

// What a selected graph part looks like must match what it does: handles only where a drag
// resizes, a move cue only where a drag moves, and double-click types in text.
test.describe('editing on the graph', () => {
  test.beforeEach(async ({ page }) => {
    await openExample(page, 'Body temperature by sex');
    await page.locator('.family-tabs [title^="Graph"]').first().click();
    await expect(page.locator('.graph-zoom svg')).toBeVisible();
  });

  test('cues match what each part can do', async ({ page }) => {
    const errors = watchErrors(page);
    const z = page.locator('.graph-zoom');
    // The X axis can be chosen but not moved or resized: an outline and nothing more.
    await z.locator('g[data-el="axis-x"] line').first().click({ force: true });
    const frame = z.locator('.sel-frame.sel');
    await expect(frame).toHaveCount(1);
    await expect(frame).not.toHaveClass(/move/);
    await expect(z.locator('.rz')).toHaveCount(0);
    await expect(frame.locator('i')).toHaveCount(0);
    // The title drags: it gets the move cue and the move cursor, still no handles.
    await z.locator('[data-el="title"]').click();
    await expect(z.locator('.sel-frame.sel.move')).toHaveCount(1);
    await expect(z.locator('.rz')).toHaveCount(0);
    expect(await z.locator('[data-el="title"]').evaluate((e) => getComputedStyle(e).cursor)).toBe('move');
    expect(await z.locator('g[data-el="axis-y"] text').first().evaluate((e) => getComputedStyle(e).cursor)).not.toBe('move');
    // The whole graph resizes: eight handles.
    await z.click({ position: { x: 6, y: 6 } });
    await expect(z.locator('.rz')).toHaveCount(8);
    expect(errors).toEqual([]);
  });

  test('double-click a category name to rename its data set', async ({ page }) => {
    const z = page.locator('.graph-zoom');
    const label = z.locator('[data-tick="ds"][data-i="0"]');
    await label.hover();
    await expect(z.locator('.sel-frame.hover .sel-tag')).toContainText('Double-click to edit');
    await label.dblclick();
    const box = page.locator('.inline-text');
    await expect(box).toBeVisible();
    await box.fill('Men');
    await box.press('Enter');
    await expect(box).toHaveCount(0);
    await expect(label).toHaveText('Men');
    // The browser's own text highlight stays off.
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
  });

  test('double-click a text label to type in it, even if the mouse shifts a little', async ({ page }) => {
    const z = page.locator('.graph-zoom');
    await page.getByRole('button', { name: 'Add text', exact: true }).click();
    const note = z.locator('[data-el="note"]');
    await expect(note).toHaveCount(1);
    const b = (await note.boundingBox())!;
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 1, y + 1);
    await page.mouse.up();
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    const box = page.locator('.inline-text');
    await expect(box).toBeVisible();
    await box.fill('n = 12');
    await box.press('Enter');
    await expect(note).toHaveText('n = 12');
    // The click did not nudge it.
    const after = (await note.boundingBox())!;
    expect(Math.abs(after.x + after.width / 2 - x)).toBeLessThan(40);
    await expect(z.locator('.sel-frame.sel.move')).toHaveCount(1);
  });
});
