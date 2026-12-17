import { test, expect } from '@playwright/test';
import { watchErrors } from './helpers';

/** A plain graph picture: X axis 0 to 10 over pixels 50 to 350, Y axis 0 to 100 over pixels 250 to 50. */
async function graphPicture(page: import('@playwright/test').Page): Promise<Buffer> {
  await page.setContent(`<canvas id="c" width="400" height="300" style="display:block"></canvas><script>
    const g = document.getElementById('c').getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300);
    g.strokeStyle = '#000'; g.beginPath(); g.moveTo(50, 250); g.lineTo(350, 250); g.moveTo(50, 250); g.lineTo(50, 50); g.stroke();
    g.fillStyle = '#c00';
    for (const [x, y] of [[110, 190], [230, 110], [290, 70]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  </script>`);
  return page.locator('#c').screenshot();
}

test('read numbers off a graph picture into a table', async ({ page, browser }) => {
  const errors = watchErrors(page);
  const maker = await browser.newPage();
  const png = await graphPicture(maker);
  await maker.close();

  await page.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await page.goto('/app/');
  await page.getByRole('button', { name: 'Read its numbers into a table' }).click();
  const dialog = page.getByRole('dialog', { name: 'Read data from a graph picture' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'figure.png', mimeType: 'image/png', buffer: png });
  const over = dialog.locator('.dg-over');
  await expect(over).toBeVisible();
  const box = (await over.boundingBox())!;
  const k = box.width / 400;
  const at = (x: number, y: number) => over.click({ position: { x: x * k, y: y * k } });

  await at(50, 250);
  await dialog.getByLabel('Value at X1').fill('0');
  await at(350, 250);
  await dialog.getByLabel('Value at X2').fill('10');
  await at(50, 250);
  await dialog.getByLabel('Value at Y1').fill('0');
  await at(50, 50);
  await dialog.getByLabel('Value at Y2').fill('100');
  await expect(dialog.locator('.dg-prompt')).toContainText('Click each point');
  await at(110, 190);
  await at(230, 110);
  await at(290, 70);
  await at(300, 200);
  await dialog.getByRole('button', { name: 'Take back the last point' }).click();
  await expect(dialog.locator('.dg-table tbody tr')).toHaveCount(3);
  const cells = await dialog.locator('.dg-table tbody tr').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('td')].slice(1).map((td) => Number(td.textContent))));
  const want = [
    [2, 30],
    [6, 70],
    [8, 90],
  ];
  cells.forEach((c, i) => {
    expect(Math.abs(c[0] - want[i][0])).toBeLessThan(0.1);
    expect(Math.abs(c[1] - want[i][1])).toBeLessThan(1);
  });
  await dialog.getByLabel('Table name').fill('Figure 2B');
  await dialog.getByRole('button', { name: 'Make table and graph' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.navigator')).toContainText('Figure 2B');
  expect(errors).toEqual([]);
});
