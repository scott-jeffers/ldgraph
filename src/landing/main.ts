// The landing page at the site root: demo clips, install button and Continue for returning visitors.
// The clips and screens under /demos/ are recorded from the app on every deploy
// (scripts/record-demos.mjs); when they are missing, as in a plain local build,
// each slot shows a quiet placeholder instead.

import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import './landing.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The clips in the "See it working" grid. Ids match scripts/record-demos.mjs. */
const DEMOS: { id: string; title: string; data: string; phone?: boolean }[] = [
  { id: 'ttest', title: 'Compare two groups with a t test', data: 'Body temperature by sex' },
  { id: 'regression', title: 'Fit a straight line', data: 'Cat body and heart weight' },
  { id: 'graphs', title: 'Try every graph style', data: 'Body temperature by sex' },
  { id: 'newtable', title: 'Start a table from sample data', data: 'XY sample data' },
  { id: 'looks', title: 'Change the look for slides', data: 'Dose-response curves' },
  { id: 'phone', title: 'Use it on a phone', data: 'Dose-response curves', phone: true },
];

const FEATURES: { title: string; text: string; points: string[]; shot: string; alt: string }[] = [
  {
    title: 'Choose the table first',
    text: 'The start screen asks what kind of data you have, then lays out the right table: XY, column, grouped, contingency, survival, parts of whole, multiple variables or nested.',
    points: ['Sample data for every table type', '28 real example data sets to explore', 'Recent projects open with one click'],
    shot: 'welcome',
    alt: 'The LDGraph start screen with table types and examples',
  },
  {
    title: 'Analyze, with the defaults you expect',
    text: 'One Analyze button lists the tests that fit the table. Choose a test and its options; each result states which test ran and cites the published method.',
    points: ['Help me choose, for when you are not sure', 'Leave out outliers without deleting them', 'Two-tailed and 95% unless you say otherwise'],
    shot: 'analyze',
    alt: 'The Analyze window with nonlinear regression chosen',
  },
  {
    title: 'Results that stay live',
    text: 'Change a value in the table and every result and graph that uses it updates. Results read like a methods section: P value, summary, effect size and confidence interval.',
    points: ['Change parameters at any time', 'Export results to a spreadsheet or a report', 'About this test explains each number'],
    shot: 'results',
    alt: 'Unpaired t test results with P value and confidence interval',
  },
  {
    title: 'Figures ready for the journal',
    text: 'Graphs draw black on white at the size you set in millimetres, with a distinct marker shape for every data set so they survive grey-scale printing.',
    points: ['Column, XY, grouped, survival and more', 'Log axes, error bars as SD, SEM or 95% CI', 'Picture export and multi-panel layouts'],
    shot: 'graph',
    alt: 'Four fitted dose-response curves with a legend',
  },
  {
    title: 'Your language, your look',
    text: 'The app comes in English, Español, Français, Deutsch, 简体中文 and 日本語, with four looks including a dark one for the microscope room.',
    points: ['Menus and results are translated', 'Graphs stay journal-white in every look', 'Keyboard shortcuts throughout'],
    shot: 'dark',
    alt: 'LDGraph in its dark look with a column graph',
  },
];

const ANALYSES: Record<string, string[]> = {
  'Compare groups': ['t test (unpaired, Welch, paired)', 'One-way ANOVA', 'Two-way ANOVA', 'Three-way ANOVA', 'Nested t test and one-way ANOVA', 'Mann-Whitney and Kruskal-Wallis', 'Multiple t or Mann-Whitney tests', 'One sample t and Wilcoxon test'],
  'Curves and regression': ['Nonlinear regression (curve fit)', 'Interpolate a standard curve', 'Simple linear regression', 'Deming regression', 'Multiple linear regression', 'Simple and multiple logistic regression', 'Area under curve'],
  'Describe and check': ['Descriptive statistics', 'Normality and lognormality tests', 'Identify outliers', 'Frequency distribution', 'Correlation and correlation matrix', 'Principal component analysis', 'Bland-Altman method comparison', 'ROC curve'],
  'Survival, counts and tools': ['Kaplan-Meier with log-rank', 'Cox proportional hazards', 'Chi-square goodness of fit', 'Fraction of total', 'Correct a list of P values', 'Row statistics', 'Transform and normalize'],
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

$('an').innerHTML = Object.entries(ANALYSES)
  .map(([k, v]) => `<div><h3>${esc(k)}</h3><ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`)
  .join('');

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
