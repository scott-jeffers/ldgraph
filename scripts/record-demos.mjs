// Records the landing page's demo clips and screens from the built app, so they always
// show the current version. Run after `npm run build`:
//
//   node scripts/record-demos.mjs [outDir=dist/demos]
//
// It serves dist/ with `vite preview`, drives the app with Playwright the way a person
// would (with a visible pointer), captures frames through the Chrome DevTools screencast
// and encodes each clip as H.264 MP4 with ffmpeg, which must be on the PATH.
// Writes <id>.mp4 and a <id>.jpg poster per clip, shot-*.jpg screens, and demos.json
// (the times at which the hero clip reaches each of its four steps).

import { chromium, devices } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve(process.argv[2] ?? 'dist/demos');
const PORT = 4179;
const URL = `http://localhost:${PORT}/app/`;
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const PHONE = { ...devices['iPhone 13'], deviceScaleFactor: 2 };
mkdirSync(OUT, { recursive: true });

if (spawnSync('ffmpeg', ['-version']).status !== 0) {
  console.error('ffmpeg is not installed; no clips recorded.');
  process.exit(1);
}

// ---- Server ------------------------------------------------------------------------

// Run vite's own script (not through npx) so killing the process really stops the server.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
for (let i = 0; ; i++) {
  try {
    if ((await fetch(URL)).ok) break;
  } catch {
    /* not up yet */
  }
  if (i > 60) throw new Error('vite preview did not start');
  await new Promise((r) => setTimeout(r, 500));
}

// ---- A visible pointer, so viewers can follow what is pressed ---------------------------

function pointerScript(touch) {
  const make = () => {
    if (document.getElementById('demo-pointer') || !document.body) return;
    const s = document.createElement('style');
    s.textContent = touch
      ? '#demo-pointer{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(30,28,59,.28);border:2px solid rgba(255,255,255,.9);z-index:2147483647;pointer-events:none;opacity:0;transition:transform .5s cubic-bezier(.3,.7,.3,1),opacity .2s}#demo-pointer.down{opacity:1}'
      : '#demo-pointer{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transition:transform .55s cubic-bezier(.3,.7,.3,1)}#demo-pointer::after{content:"";position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;background:rgba(210,63,116,.35);transform:scale(0);opacity:0}#demo-pointer.down::after{animation:demo-pulse .45s ease-out}@keyframes demo-pulse{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}';
    document.head.append(s);
    const p = document.createElement('div');
    p.id = 'demo-pointer';
    if (!touch) p.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 9.5-6.2 1.2L7.4 19z" fill="#1e1c3b" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    p.style.transform = `translate(${innerWidth * 0.6}px, ${innerHeight * 0.55}px)`;
    document.body.append(p);
  };
  window.__demoMove = (x, y) => {
    make();
    const p = document.getElementById('demo-pointer');
    p.style.transform = `translate(${x}px, ${y}px)`;
  };
  window.__demoPress = () => {
    const p = document.getElementById('demo-pointer');
    if (!p) return;
    p.classList.remove('down');
    void p.offsetWidth;
    p.classList.add('down');
    if (touch) setTimeout(() => p.classList.remove('down'), 450);
  };
  document.addEventListener('DOMContentLoaded', make);
}

async function newPage(browser, opts, touch = false) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => localStorage.setItem('ldgraph.tour', 'seen'));
  await ctx.addInitScript(pointerScript, touch);
  // Toasts are status messages for a person at the keyboard; in a clip they only cover the work.
  await ctx.addInitScript(() => {
    const s = document.createElement('style');
    s.textContent = '.toasts{display:none!important}';
    document.addEventListener('DOMContentLoaded', () => document.head.append(s));
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  return page;
}

const pause = (page, ms) => page.waitForTimeout(ms);

async function point(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) return;
  await page.evaluate(([x, y]) => window.__demoMove(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
  await pause(page, 650);
}

async function press(page, locator, after = 900) {
  await point(page, locator);
  await page.evaluate(() => window.__demoPress());
  await locator.click();
  await pause(page, after);
}

async function choose(page, select, label, after = 1400) {
  await point(page, select);
  await page.evaluate(() => window.__demoPress());
  await select.selectOption({ label });
  await pause(page, after);
}

// ---- Recording ----------------------------------------------------------------------

/**
 * Records `act` into <id>.mp4. `act` gets mark(), which returns seconds since the clip
 * began, for step markers. The poster is the last frame: the result the clip leads to.
 */
async function record(page, id, act, width) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ data: f.data, ts: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  const vp = page.viewportSize();
  const dpr = await page.evaluate(() => devicePixelRatio);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: Math.round(vp.width * dpr), maxHeight: Math.round(vp.height * dpr) });
  // Nudge one repaint so the clip has a first frame even if nothing moves at the start.
  await page.evaluate(() => window.__demoMove(innerWidth * 0.6, innerHeight * 0.55));
  await pause(page, 300);
  const start = Date.now() / 1000;
  const result = await act(() => Math.max(0, Date.now() / 1000 - start));
  await pause(page, 1800);
  const stop = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  if (frames.length < 2) throw new Error(`${id}: no frames captured`);

  const dir = mkdtempSync(join(tmpdir(), `demo-${id}-`));
  const t0 = frames[0].ts;
  let list = '';
  frames.forEach((f, i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, name), Buffer.from(f.data, 'base64'));
    // The screencast only sends a frame when the page changes, so the last frame holds until the end.
    const next = i + 1 < frames.length ? frames[i + 1].ts : Math.max(stop, f.ts + 1.5);
    list += `file '${name}'\nduration ${Math.max(0.001, next - f.ts).toFixed(3)}\n`;
  });
  const last = `f${String(frames.length - 1).padStart(5, '0')}.jpg`;
  list += `file '${last}'\n`;
  writeFileSync(join(dir, 'list.txt'), list);
  const enc = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-vf', `fps=30,scale=${width}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-movflags', '+faststart', '-an', join(OUT, `${id}.mp4`)],
    { cwd: dir, stdio: 'inherit' },
  );
  if (enc.status !== 0) throw new Error(`${id}: ffmpeg failed`);
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, last), '-vf', `scale=${width}:-2:flags=lanczos`, '-q:v', '4', join(OUT, `${id}.jpg`)]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${id}.mp4: ${frames.length} frames, ${(Math.max(stop, frames.at(-1).ts + 1.5) - t0).toFixed(1)} s`);
  return { result, firstFrame: t0 - start };
}

async function shot(page, name, width = 1600) {
  const png = join(tmpdir(), `shot-${name}.png`);
  await page.screenshot({ path: png, style: '#demo-pointer{visibility:hidden}' });
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', `scale=${width}:-2:flags=lanczos`, '-q:v', '4', join(OUT, `shot-${name}.jpg`)]);
  rmSync(png, { force: true });
}

// ---- The app ------------------------------------------------------------------------

async function openExample(page, title, { show = false, go = true } = {}) {
  if (go) await page.goto(URL);
  const all = page.getByRole('button', { name: /Browse \d+ example data sets/ });
  if (show) await press(page, all, 700);
  else await all.click();
  const option = page.getByRole('option', { name: title, exact: true });
  if (show) await press(page, option, 600);
  else await option.click();
  const open = page.getByRole('button', { name: 'Open example' });
  if (show) await press(page, open, 1500);
  else await open.click();
  await page.locator('.family-tabs').waitFor();
  await pause(page, show ? 0 : 900);
}

const tabs = (page) => page.locator('.family-tabs');
const dialog = (page) => page.getByRole('dialog');

async function analyze(page, name, after = 2600) {
  await press(page, tabs(page).getByTitle('Analyze this table'), 900);
  await press(page, dialog(page).locator('.an-item:not(.later)', { hasText: name }).first(), 1200);
  const d = dialog(page);
  for (let i = 0; i < 3 && (await d.isVisible().catch(() => false)); i++) await press(page, d.locator('.btn.primary'), 900);
  await pause(page, after);
}

const graphTab = (page) => tabs(page).locator('[title^="Graph:"]').first();

// ---- The clips ----------------------------------------------------------------------

const browser = await chromium.launch();
const failed = [];
const hero = [];

// DEMOS=builder,formulas records only those clips (for trying a change to one).
const only = process.env.DEMOS?.split(',');
async function clip(id, run) {
  if (only && !only.includes(id)) return;
  try {
    await run();
  } catch (e) {
    failed.push(id);
    console.error(`${id}: ${e.message.split('\n')[0]}`);
  }
}

await clip('hero', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Dose-response curves');
  const { result, firstFrame } = await record(
    page,
    'hero',
    async (mark) => {
      const marks = [0];
      await pause(page, 1600);
      await press(page, tabs(page).getByTitle('Analyze this table'), 300);
      marks.push(mark());
      await pause(page, 700);
      await press(page, dialog(page).locator('.an-item', { hasText: 'Nonlinear regression' }).first(), 1800);
      await press(page, dialog(page).locator('.btn.primary'), 200);
      marks.push(mark());
      await pause(page, 3200);
      await press(page, graphTab(page), 200);
      marks.push(mark());
      await pause(page, 3200);
      return marks;
    },
    1600,
  );
  hero.push(...result.map((t) => Math.round((t - firstFrame) * 10) / 10));
  await shot(page, 'graph');
  await page.context().close();
});

await clip('ttest', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Body temperature by sex');
  await record(
    page,
    'ttest',
    async () => {
      await pause(page, 1200);
      await press(page, tabs(page).getByTitle('Analyze this table'), 900);
      await press(page, dialog(page).locator('.an-item', { hasText: /^t test/ }).first(), 1400);
      await press(page, dialog(page).locator('.btn.primary'), 3200);
      await shot(page, 'results');
      await press(page, graphTab(page), 3000);
    },
    1280,
  );
  await page.context().close();
});

await clip('regression', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Cat body and heart weight');
  await record(
    page,
    'regression',
    async () => {
      await pause(page, 1200);
      await analyze(page, 'Simple linear regression', 3000);
      await press(page, graphTab(page), 3000);
    },
    1280,
  );
  await page.context().close();
});

// For the Learn panel's "Fit a curve to your data" walkthrough (not shown on the landing page).
await clip('curvefit', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Exponential decay');
  await record(
    page,
    'curvefit',
    async () => {
      await pause(page, 1200);
      await analyze(page, 'Nonlinear regression (curve fit)', 3000);
      await press(page, graphTab(page), 3000);
    },
    1280,
  );
  await page.context().close();
});

await clip('graphs', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Body temperature by sex');
  await graphTab(page).click();
  await pause(page, 1000);
  await record(
    page,
    'graphs',
    async () => {
      await pause(page, 1000);
      for (const type of ['Bars', 'Box and whiskers', 'Violin', 'Bars and points', 'Every value']) {
        await press(page, page.getByRole('radio', { name: type, exact: true }), 1500);
      }
    },
    1280,
  );
  await page.context().close();
});

await clip('newtable', async () => {
  const page = await newPage(browser, DESKTOP);
  await page.goto(URL);
  await pause(page, 800);
  await shot(page, 'welcome');
  await record(
    page,
    'newtable',
    async () => {
      await pause(page, 900);
      await press(page, page.locator('.welcome-kinds').getByRole('button', { name: /^XY\b/ }).first(), 1000);
      const d = dialog(page);
      await press(page, d.locator('label.radio').filter({ hasText: /^Sample data: / }).first(), 900);
      await press(page, d.getByRole('button', { name: 'Create table' }), 1800);
      await press(page, tabs(page).getByTitle('Make another graph of this table'), 1400);
      await press(page, dialog(page).getByRole('button', { name: 'Create graph' }), 2600);
    },
    1280,
  );
  await page.context().close();
});

await clip('looks', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Dose-response curves');
  await graphTab(page).click();
  await pause(page, 800);
  await tabs(page).getByTitle('Analyze this table').click();
  await dialog(page).locator('.an-item', { hasText: 'Nonlinear regression' }).first().click();
  await page.waitForTimeout(400);
  await shot(page, 'analyze');
  await page.keyboard.press('Escape');
  await pause(page, 500);
  const look = page.getByRole('combobox', { name: 'Look' });
  await record(
    page,
    'looks',
    async () => {
      await pause(page, 900);
      for (const l of ['Notebook', 'Fluorescence (dark)', 'Bench classic']) await choose(page, look, l, 1700);
    },
    1280,
  );
  await look.selectOption({ label: 'Fluorescence (dark)' });
  await pause(page, 500);
  await shot(page, 'dark');
  await page.context().close();
});

await clip('phone', async () => {
  const page = await newPage(browser, PHONE, true);
  await page.goto(URL);
  await pause(page, 900);
  await shot(page, 'phone-start', 584);
  await record(
    page,
    'phone',
    async () => {
      await pause(page, 800);
      await openExample(page, 'Dose-response curves', { show: true, go: false });
      await pause(page, 1200);
      await shot(page, 'phone-table', 584);
      await press(page, tabs(page).getByText('Dose Response').last(), 2600);
      await shot(page, 'phone-graph', 584);
    },
    584,
  );
  await page.context().close();
});

// A spreadsheet formula typed into the table, filled down, and followed when the data change.
await clip('formulas', async () => {
  const page = await newPage(browser, DESKTOP);
  await openExample(page, 'Cat body and heart weight');
  await page.locator('.family-tabs [title^="Data table:"]').first().click();
  await pause(page, 600);
  const c = await page.locator('.hdr-cols th').count();
  await page.getByRole('button', { name: 'Add a data set' }).click();
  await pause(page, 600);
  const cell = (r, col = c) => page.locator(`[data-r="${r}"][data-c="${col}"]`);
  await record(
    page,
    'formulas',
    async () => {
      await pause(page, 900);
      await press(page, cell(0), 500);
      await page.keyboard.type('=ROUND(B1/A1, 2)', { delay: 110 });
      await pause(page, 700);
      await page.keyboard.press('Enter');
      await pause(page, 900);
      await press(page, cell(0), 400);
      await point(page, cell(9));
      await page.keyboard.down('Shift');
      await cell(9).click();
      await page.keyboard.up('Shift');
      await pause(page, 500);
      await page.keyboard.press('Control+d');
      await pause(page, 1600);
      await press(page, cell(0), 1000);
      await shot(page, 'table');
      await press(page, cell(0, 1), 400);
      await page.keyboard.type('20', { delay: 160 });
      await page.keyboard.press('Enter');
      await pause(page, 2200);
    },
    1280,
  );
  await page.context().close();
});

// The graph builder: drag columns into place and see the graph before making it.
await clip('builder', async () => {
  const page = await newPage(browser, DESKTOP);
  await page.goto(URL);
  await pause(page, 800);
  await page.locator('.ex-card').filter({ hasText: 'State test scores (synthetic)' }).click();
  const gb = page.getByRole('dialog', { name: /^Graph builder/ });
  await gb.waitFor();
  await pause(page, 800);
  const drag = async (name, zone) => {
    const from = gb.getByRole('button', { name });
    const to = gb.locator(`[data-zone="${zone}"]`);
    await point(page, from);
    await page.evaluate(() => window.__demoPress());
    await point(page, to);
    await from.dragTo(to);
    await pause(page, 1100);
  };
  await record(
    page,
    'builder',
    async () => {
      await pause(page, 900);
      await drag('Verbal score', 'x');
      await drag('Math score', 'y');
      await drag('Region', 'color');
      await choose(page, gb.getByLabel('Column for Panels'), 'Year', 1500);
      await press(page, gb.getByRole('radio', { name: 'Straight line' }), 1500);
      await shot(page, 'builder');
      await press(page, gb.getByRole('button', { name: 'Make this a graph' }), 2600);
      await shot(page, 'layout');
    },
    1280,
  );
  await page.context().close();
});

await browser.close();
server.kill();

if (!only || hero.length) writeFileSync(join(OUT, 'demos.json'), JSON.stringify({ hero: hero.length === 4 ? hero : undefined }));
if (failed.length) {
  console.error(`Not recorded: ${failed.join(', ')}. The landing page shows placeholders for them.`);
  process.exit(1);
}
