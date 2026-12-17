// The landing page at the site root: demo clips, install button and Continue for returning visitors.
// The clips and screens under /demos/ are recorded from the app on every deploy
// (scripts/record-demos.mjs); when they are missing, as in a plain local build,
// each slot shows a quiet placeholder instead.

import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import './landing.css';
import { API_URL } from '../brand';
import { mountSpecimen } from './specimen';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The clips in the "See it working" grid. Ids match scripts/record-demos.mjs. */
const DEMOS: { id: string; title: string; data: string; phone?: boolean }[] = [
  { id: 'formulas', title: 'Type a formula and fill it down', data: 'Cat body and heart weight' },
  { id: 'builder', title: 'Drag columns into a graph', data: 'State test scores (made up)' },
  { id: 'ttest', title: 'Compare two groups with a t test', data: 'Body temperature by sex' },
  { id: 'regression', title: 'Fit a straight line', data: 'Cat body and heart weight' },
  { id: 'graphs', title: 'Try every graph style', data: 'Body temperature by sex' },
  { id: 'phone', title: 'Use it on a phone', data: 'Dose-response curves', phone: true },
];

const FEATURES: { title: string; text: string; points: string[]; shot: string; alt: string }[] = [
  {
    title: 'A table that works like a spreadsheet',
    text: 'Choose the kind of table first (XY, column, grouped, survival, contingency and more), then type, paste and calculate the way you already do in a spreadsheet.',
    points: ['Formulas such as =AVERAGE(B1:B6), filled down with the handle', 'Copy and paste keep their references, F4 pins them', 'Number formats, hidden rows, a frozen first column'],
    shot: 'table',
    alt: 'A data table with a formula in the formula bar and computed cells tinted green',
  },
  {
    title: 'Analyze, with the defaults you expect',
    text: 'One Analyze button lists the tests that fit the table. Choose a test and its options; each result states which test ran and cites the published method.',
    points: ['Help me choose, for when you are not sure', 'Two-tailed and 95% unless you say otherwise', 'Send a result to a new table to graph it'],
    shot: 'analyze',
    alt: 'The Analyze window with nonlinear regression chosen',
  },
  {
    title: 'Results that stay live',
    text: 'Change a value in the table and every result and graph that uses it updates. Results read like a methods section: P value, summary, effect size and confidence interval.',
    points: ['Exclude a value from analyses, or hide a point on one graph only', 'Change parameters at any time', 'About this test explains each number'],
    shot: 'results',
    alt: 'Unpaired t test results with P value and confidence interval',
  },
  {
    title: 'Graphs from a drag or a template',
    text: 'Drag columns onto X, Y, color and panels in the graph builder and watch the graph form before you make it. Or start from a template and keep the look you like.',
    points: ['A panel for each year, group or condition in one go', 'A fitted curve with the data line together', 'Black on white at the size you set, a marker shape for every data set'],
    shot: 'builder',
    alt: 'The graph builder with Verbal score on X, Math score on Y, colored by region, a panel per year',
  },
  {
    title: 'Figures and reports for the paper',
    text: 'Arrange graphs into a multi-panel figure, make them the same size and center them on the page, then print or export it. Reports gather tables, results and graphs into one document.',
    points: ['PDF, SVG and PNG at journal sizes', 'A picture you export remembers its data: drop it back in to edit', 'Panel letters, free-form text and pictures'],
    shot: 'layout',
    alt: 'A figure layout with eight graph panels on one page',
  },
  {
    title: 'Your language, your look',
    text: 'The app comes in English, Español, Français, Deutsch, 简体中文 and 日本語, with four looks including a dark one for the microscope room.',
    points: ['Menus and results are translated', 'Graphs stay journal-white in every look', 'Keyboard shortcuts throughout'],
    shot: 'dark',
    alt: 'LDGraph in its dark look with a column graph',
  },
];

/** "Share it, check it, learn it": a title and one sentence each. */
const MORE: [string, string][] = [
  ['Share a link', 'The whole project travels inside the link: data, results and graphs. Whoever opens it gets their own copy.'],
  ['Lock it with a passphrase', 'Encrypted in your browser before it leaves. Only someone with the passphrase can open it.'],
  ['Split a long link', 'Big projects go as a few shorter links, for chat apps that cut long messages.'],
  ['Read data from a graph', 'Drop in a picture of a published graph, mark two values on each axis, and click the points to get the numbers back.'],
  ['Learn by doing', 'Walkthroughs point at the next control and wait for you to press it, with a short clip beside each one.'],
  ['Back up everything', 'One file holds every project in this browser. Restore it on another computer next to what is already there.'],
];

const ANALYSES: Record<string, string[]> = {
  'Compare groups': ['t test (unpaired, Welch, paired)', 'One-way ANOVA', 'Two-way ANOVA', 'Three-way ANOVA', 'Nested t test and one-way ANOVA', 'Mann-Whitney and Kruskal-Wallis', 'Multiple t or Mann-Whitney tests', 'One sample t and Wilcoxon test', 'Equivalence test (TOST)'],
  'Curves and regression': ['Nonlinear regression (curve fit)', 'Interpolate a standard curve', 'Simple linear regression', 'Deming regression', 'Multiple linear regression', 'Simple and multiple logistic regression', 'Poisson and negative binomial regression', 'General linear model (ANCOVA) with LS means', 'Designed experiments: factorial and response surface fits with a profiler', 'Area under curve'],
  'Describe and check': ['Descriptive statistics', 'Normality and lognormality tests', 'Identify outliers', 'Frequency distribution', 'Correlation and correlation matrix', 'Principal component analysis', 'Cluster analysis and clustered heatmaps', 'Bland-Altman method comparison', 'Control charts and process capability (Cpk)', 'Gauge R&R', 'Stability and shelf life (ICH Q1E)', 'ROC curve', 'Distribution fits and tolerance intervals'],
  'Survival, counts and tools': ['Kaplan-Meier with log-rank', 'Cox proportional hazards', 'Chi-square goodness of fit', "Cohen's kappa", 'Cochran-Mantel-Haenszel', 'Fraction of total', 'Correct a list of P values', 'Row statistics', 'Transform and normalize'],
};

const PLAY = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>';

$('grid').innerHTML = DEMOS.map(
  (d) =>
    `<button type="button" class="card media${d.phone ? ' phone' : ''}" data-id="${d.id}">` +
    `<video muted loop playsinline preload="none" poster="/demos/${d.id}.jpg"><source src="/demos/${d.id}.mp4" type="video/mp4"></video>` +
    `<span class="play">${PLAY}</span><span class="t"><b>${esc(d.title)}</b><span>${esc(d.data)}</span></span></button>`,
).join('');

$('feats').innerHTML = FEATURES.map(
  (f) =>
    `<div class="feat"><div class="txt"><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p><ul>${f.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` +
    `<div class="shot media"><img src="/demos/shot-${f.shot}.jpg" alt="${esc(f.alt)}" loading="lazy"></div></div>`,
).join('');

$('more-list').innerHTML = MORE.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('');

$('an').innerHTML = Object.entries(ANALYSES)
  .map(([k, v]) => `<div><h3>${esc(k)}</h3><ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`)
  .join('');

mountSpecimen();

// ---- Claude connector address, with a copy button -----------------------------------

const mcpUrl = `${API_URL}/mcp`;
$('mcp-url').textContent = mcpUrl;
const copyBtn = $<HTMLButtonElement>('copy-url');
copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(mcpUrl);
    copyBtn.textContent = 'Copied';
  } catch {
    // No clipboard access: select the address so Ctrl+C works.
    const r = document.createRange();
    r.selectNodeContents($('mcp-url'));
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(r);
    copyBtn.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => (copyBtn.textContent = 'Copy'), 2400);
});

$('ver').textContent = `LDGraph ${__APP_VERSION__}. Free software under the AGPL.`;

// ---- Missing media: a quiet placeholder in place of a broken picture ----------------

function markMissing(el: Element | null) {
  el?.closest('.media')?.classList.add('missing');
}
for (const img of document.querySelectorAll<HTMLImageElement>('.media img')) {
  if (img.complete && img.naturalWidth === 0) markMissing(img);
  img.addEventListener('error', () => markMissing(img));
}
// A video's poster has no error event, so probe it; a missing clip errors on its <source>.
for (const v of document.querySelectorAll<HTMLVideoElement>('.media video')) {
  const probe = new Image();
  probe.onerror = () => markMissing(v);
  probe.src = v.poster;
  v.querySelector('source')?.addEventListener('error', () => markMissing(v));
}

// ---- Hero player: the four steps follow the clip; pressing one jumps there ----------

const hero = $<HTMLVideoElement>('hero-video');
const steps = [...document.querySelectorAll<HTMLButtonElement>('#steps button')];
const pp = $<HTMLButtonElement>('pp');
let marks = [0, 0, 0, 0];
fetch('/demos/demos.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((j: { hero?: number[] } | null) => {
    if (j?.hero?.length === 4) marks = j.hero;
  })
  .catch(() => {});

const setStep = (n: number) => steps.forEach((b, i) => b.classList.toggle('on', i === n));
const syncButton = () => (pp.textContent = hero.paused ? 'Play' : 'Pause');
hero.addEventListener('timeupdate', () => {
  let n = 0;
  marks.forEach((m, i) => {
    if (hero.currentTime >= m) n = i;
  });
  setStep(n);
});
hero.addEventListener('play', syncButton);
hero.addEventListener('pause', syncButton);
steps.forEach((b, i) =>
  b.addEventListener('click', () => {
    hero.currentTime = marks[i] ?? 0;
    setStep(i);
    void hero.play().catch(() => {});
  }),
);
pp.addEventListener('click', () => (hero.paused ? void hero.play().catch(() => {}) : hero.pause()));
if (!reduceMotion) void hero.play().catch(syncButton);

// ---- Demo cards: play while on screen; select one to watch it larger ---------------

const cards = [...document.querySelectorAll<HTMLButtonElement>('.card')];
if (!reduceMotion && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target.querySelector('video')!;
        if (e.isIntersecting) void v.play().catch(() => {});
        else v.pause();
      }
    },
    { threshold: 0.6 },
  );
  cards.forEach((c) => io.observe(c));
}

const viewer = $<HTMLDialogElement>('viewer');
const viewerVideo = $<HTMLVideoElement>('viewer-video');
cards.forEach((c) =>
  c.addEventListener('click', () => {
    if (c.classList.contains('missing')) return;
    const d = DEMOS.find((x) => x.id === c.dataset.id)!;
    viewerVideo.src = `/demos/${d.id}.mp4`;
    viewerVideo.poster = `/demos/${d.id}.jpg`;
    viewer.classList.toggle('phone', !!d.phone);
    $('viewer-cap').textContent = `${d.title}. ${d.data}, recorded in the app.`;
    viewer.showModal();
    void viewerVideo.play().catch(() => {});
  }),
);
viewer.addEventListener('close', () => viewerVideo.pause());
viewer.addEventListener('click', (e) => {
  if (e.target === viewer) viewer.close();
});

// ---- Install, and "welcome back" for people who already use the app ----------------

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}
let installPrompt: InstallPrompt | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as InstallPrompt;
});

function installHelp(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'In Safari, tap the Share button, then “Add to Home Screen”.';
  if (/Android/.test(ua)) return 'In Chrome, open the ⋮ menu and choose “Install app”.';
  if (/Edg\//.test(ua)) return 'In Edge, open the … menu, then Apps › “Install LDGraph”.';
  if (/Chrome\//.test(ua)) return 'In Chrome, click the install icon at the right of the address bar, or open the ⋮ menu › “Cast, save and share” › “Install page as app”.';
  if (/Firefox\//.test(ua)) return "Firefox doesn't install web apps. LDGraph works fully in a tab, and offline once loaded. Open it in Chrome or Edge to install it.";
  if (/Safari\//.test(ua)) return 'In Safari on a Mac (macOS 14 or later), choose File › “Add to Dock”.';
  return 'Open LDGraph in Chrome or Edge to install it as an app.';
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-install]')) {
  b.addEventListener('click', async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      installPrompt = null;
      return;
    }
    const help = $('install-help');
    help.textContent = installHelp();
    help.hidden = false;
    help.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

// Firefox can't install web apps, so the header doesn't offer it there (the hero's
// button still explains why when pressed).
if (/Firefox\//.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)) $('inst-link').hidden = true;

// People who already use the app: the one pill in the header says Continue.
try {
  if (localStorage.getItem('ldgraph.version')) {
    const open = $('open');
    open.classList.add('back');
    open.setAttribute('aria-label', 'Continue in LDGraph');
    open.querySelector('.open-main')!.textContent = 'Continue';
    (open.querySelector('.open-sub') as HTMLElement).hidden = false;
  }
} catch {
  /* storage blocked: the pill keeps saying Open the app */
}

// The same service worker as the app, so the app is ready offline after a first visit here.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
}
