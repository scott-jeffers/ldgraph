/**
 * The documentation site (ldgraph.com/docs): static pages written from the same help topics
 * the app shows in its Help panel, plus a quick start, the graph types and the keyboard
 * shortcuts. Built with the app, so the docs and the app never disagree.
 */
import { API_URL, APP_DOMAIN, APP_NAME, APP_PATH, APP_TAGLINE, SOURCE_URL } from '../brand';
import { TOPICS, type HelpGroup, type HelpTopic } from '../help/topics';
import { SHORTCUTS } from '../menu/shortcuts';
import { choicesFor } from '../graph/graphTypes';
import { newTable } from '../model/factory';
import { KINDS } from '../model/kinds';
import type { TableKind } from '../model/types';

export interface DocFile {
  path: string;
  html: string;
}

const GROUPS: HelpGroup[] = ['Start here', 'Data tables', 'Analyses', 'Graphs and layouts', 'Ideas'];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Guides written for the site, listed under Start here before the help topics. */
interface Guide {
  id: string;
  title: string;
  summary: string;
  body: () => string;
}

const KIND_ORDER: TableKind[] = ['xy', 'column', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested'];

const GUIDES: Guide[] = [
  {
    id: 'quick-start',
    title: 'Quick start',
    summary: 'From an empty project to a finished, exported figure in five steps.',
    body: () => `
      <ol class="steps">
        <li><h3>Choose a table type</h3><p>On the start screen, pick the kind of table that matches how your data is arranged: XY for a measurement against a value you set, Column for separate groups, Grouped for two factors, and so on. Each type comes with a sample data set to try.</p></li>
        <li><h3>Enter or paste your data</h3><p>Type into the table or paste from a spreadsheet. Each column is a data set; give it a title in the header. Right-click any cell for more, such as inserting rows or excluding a value.</p></li>
        <li><h3>Analyze</h3><p>Press <b>Analyze</b> above the table to see the tests that fit it. Not sure which one? Choose <b>Help me choose</b>. Results land on their own sheet and update whenever the data change.</p></li>
        <li><h3>Make a graph</h3><p>Press <b>Graph</b> and pick a style from the previews. Click any part of the graph to select it and change it in Format graph, or drag labels to move them.</p></li>
        <li><h3>Build the figure and export it</h3><p>Add a layout to arrange several graphs, tables and text on one page with panel letters. Then use <b>Picture</b> to save it as PDF, SVG, PNG or TIFF at the size the journal asks for.</p></li>
      </ol>
      <p>Everything is saved in your browser as you work. Use <b>File</b> to keep a copy of the project on your computer.</p>`,
  },
  {
    id: 'graph-types',
    title: 'Graph types',
    summary: 'Every graph LDGraph draws, by the kind of table it comes from.',
    body: () =>
      KIND_ORDER.map((k) => {
        const t = newTable(k, 'Example', {});
        const choices = choicesFor(t);
        return `<section class="kind"><h2>${esc(KINDS[k].name)} tables</h2><ul class="type-list">${choices
          .map((c) => `<li><b>${esc(c.name)}</b><span>${esc(c.note)}</span></li>`)
          .join('')}</ul></section>`;
      }).join(''),
  },
  {
    id: 'shortcuts',
    title: 'Every keyboard shortcut',
    summary: 'Keys and pointer moves for the whole app. On a Mac, ⌘ stands in for Ctrl.',
    body: () =>
      SHORTCUTS.map(
        (g) => `<section class="kind"><h2>${esc(g.title)}</h2><table class="keys"><tbody>${g.items
          .map((s) => `<tr><td>${keys(s.keys)}${s.alt ? ` <span class="or">or</span> ${keys(s.alt)}` : ''}</td><td>${esc(s.label)}</td></tr>`)
          .join('')}</tbody></table></section>`,
      ).join(''),
  },
  {
    id: 'claude',
    title: 'Use LDGraph from Claude',
    summary: 'Ask Claude to analyze and graph your data, and get back a finished project to open, check and change.',
    body: () => `
      <p>${APP_NAME} has a small open-source server that Claude, and other assistants that speak the Model Context Protocol, can call. Describe your data and what you want to know; Claude builds the project with ${APP_NAME}'s own statistics and graph code and gives you the results, a picture of each graph, and a link that opens the whole project in ${APP_NAME}, with every result still linked to its data.</p>
      <h2>Add it to Claude</h2>
      <ol>
        <li>In Claude, open Settings, then Connectors, choose Add, then Add custom connector. (On Team and Enterprise plans an owner adds it for everyone.)</li>
        <li>Name it ${APP_NAME}, paste <code>${API_URL}/mcp</code> as its address, and choose No sign in. No account or key is needed.</li>
        <li>In a chat, turn the connector on, paste or describe your data, and ask. For example: <i>“Tumor volume at day 21. Vehicle: 412, 388, 455, 501, 397, 430. Drug: 290, 305, 262, 318, 274, 301. Is the drug different? Bar graph with SEM and the stars.”</i></li>
      </ol>
      <p>Claude Code and other tools that take a remote MCP server use the same address.</p>
      <h2>What Claude can do with it</h2>
      <ul>
        <li><b>Make a project</b>: data tables, analyses and graphs together, with the results, graph pictures and a link to open it all.</li>
        <li><b>Open a file you give Claude</b>: CSV or Excel, an <code>.ldgraph</code> project, or a data file from another graphing program, attached to the chat or as a web link. Claude gets its tables, runs the analyses and graphs you ask for, and gives you a link to all of it.</li>
        <li><b>Run one analysis</b>: t tests, ANOVA with multiple comparisons, nonparametric tests, linear and nonlinear regression, survival curves with the log-rank test, contingency tables and more, with the same defaults as the app (two-tailed P values, 95% confidence intervals).</li>
        <li><b>Draw a graph</b> as a picture, and as SVG for a journal.</li>
        <li><b>Save the data</b> as a data-table file other graphing programs open, or as an <code>.ldgraph</code> project file.</li>
        <li><b>Read a link</b> someone sent you, explain the results, change the project and hand back a new link.</li>
      </ul>
      <h2>Where your data goes</h2>
      <p>The ${APP_NAME} app itself never uploads anything, and that doesn't change. The server is a separate door that only people who ask Claude go through: what you give Claude goes to Claude and to this server, which builds the project in memory, answers, and forgets it. A file you give by web link is downloaded once, for that one answer, and not kept. It has no database and keeps no copies, and it doesn't log what you send. The link it makes holds the project after the <code>#</code>, the part browsers never send to a server, so opening it uploads nothing either.</p>
      <h2>Limits</h2>
      <p>Each request can carry up to 1 MB, or a file of up to 6 MB to open: 20 tables, 40 analyses, 40 graphs and 100,000 values. Each address can make 60 requests a minute. Bigger projects belong in the app, where there is no limit but your computer.</p>
      <h2>For scripts</h2>
      <p>The same tools answer plain HTTP at <code>${API_URL}/v1/</code>, so any language can use them. <code>GET /v1/guide</code> describes the table types, analyses and graph types. For example, to get a graph as a PNG:</p>
      <pre><code>curl -X POST '${API_URL}/v1/graph?format=png' -H 'Content-Type: application/json' -o graph.png \\
  -d '{"table": {"type": "column", "data_sets": [{"title": "Vehicle", "values": [412, 388, 455, 501]}, {"title": "Drug", "values": [290, 305, 262, 318]}]}, "graph": {"type": "bars"}, "analysis": {"type": "ttest"}}'</code></pre>
      <p>The other endpoints are <code>/v1/project</code>, <code>/v1/open</code> (a file as text, base64 or a link), <code>/v1/analyze</code>, <code>/v1/export</code> (data tables as a file other graphing programs open) and <code>/v1/read-link</code>. The server is in the <a href="${SOURCE_URL}/tree/main/server">server folder of the source</a>, under the same AGPL license as the app, so you can run your own copy.</p>
      <p class="muted">Links open at <a href="https://${APP_DOMAIN}/${APP_PATH}">${APP_DOMAIN}/${APP_PATH}</a>.</p>`,
  },
  {
    id: 'files',
    title: 'Files, saving and backups',
    summary: 'What LDGraph saves, where, and the files it opens and writes.',
    body: () => `
      <p>${APP_NAME} saves every change in your browser on this computer as you work. The chip under the app name tells you where the project stands: kept in this browser only, saved to a file, or changed since the file was saved.</p>
      <h2>Projects</h2>
      <p>File, Save writes the whole project (tables, results, graphs and layouts) to one <code>.ldgraph</code> file. In browsers that allow it, later saves go straight back to the same file; elsewhere each save downloads a fresh copy.</p>
      <h2>Sharing a project</h2>
      <p>Share makes a link that holds the whole project, packed and compressed after the <code>#</code> of the address. Browsers never send that part to a server, so nothing is uploaded: whoever opens the link sees every table, result, graph and layout, view only, and can choose Save a copy to keep and edit it. Bigger projects make longer links. The Share window shows how long yours is and where it will travel; when a link is too long, send the <code>.ldgraph</code> file instead.</p>
      <h2>Back up everything</h2>
      <p>The start screen shows when you last backed up and how much room the browser gives ${APP_NAME}. Back up writes every project into one <code>.zip</code>. Restore, or opening that zip, adds its projects alongside yours and never replaces anything.</p>
      <h2>Bringing data in</h2>
      <p>Import data reads CSV and TSV text files and Excel workbooks (<code>.xlsx</code>, one table per sheet). You can choose several files at once. Pasting from a spreadsheet works too, including numbers written with a decimal comma.</p>
      <h2>Taking results out</h2>
      <ul>
        <li>Graphs and layouts: PDF and SVG (text stays text), PNG and TIFF at 600 dpi.</li>
        <li>Every graph at once as one zip, and every layout as one multi-page PDF.</li>
        <li>Results: CSV or an Excel workbook with one sheet per result.</li>
        <li>Data tables: CSV, or every table in one Excel workbook.</li>
        <li>A project report to print, save as PDF, or keep as a web page.</li>
      </ul>`,
  },
];

function keys(k: string): string {
  return k
    .split('+')
    .map((p) => `<kbd>${esc(p === 'Mod' ? 'Ctrl' : p)}</kbd>`)
    .join('<span class="plus">+</span>');
}

const GROUP_BLURB: Record<HelpGroup, string> = {
  'Start here': 'How the app is put together and where your work is kept.',
  'Data tables': 'Choosing a table type and entering data the way the analyses expect.',
  Analyses: 'What each test asks, what to check first, and the defaults it uses.',
  'Graphs and layouts': 'Graphs, figures and getting them into a journal.',
  Ideas: 'The statistics behind the results, in plain words.',
};

function topicHtml(t: HelpTopic): string {
  const related = (t.related ?? []).map((id) => TOPICS.find((x) => x.id === id)).filter((x): x is HelpTopic => !!x);
  return `
    <p class="chip"><span class="dot"></span>${esc(t.group)}</p>
    <h1>${esc(t.title)}</h1>
    <p class="lead">${esc(t.summary)}</p>
    ${(t.body ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}
    ${t.id === 'keyboard' ? `<p><a href="shortcuts.html">See every keyboard shortcut</a></p>` : ''}
    ${
      t.checks?.length
        ? `<section class="box checks"><h2>Before you trust the result</h2><ul>${t.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>`
        : ''
    }
    ${t.defaults ? `<section class="box defaults"><h2>Defaults</h2><p>${esc(t.defaults)}</p></section>` : ''}
    ${t.cite?.length ? `<section class="sources"><h2>Sources</h2><ul>${t.cite.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>` : ''}
    ${
      related.length
        ? `<section class="related"><h2>Read next</h2><div class="cards">${related
            .map((r) => `<a class="card" href="${r.id}.html"><b>${esc(r.title)}</b><span>${esc(r.summary)}</span></a>`)
            .join('')}</div></section>`
        : ''
    }`;
}

function sidebar(current: string): string {
  const link = (id: string, title: string) => `<li><a href="${id}.html"${id === current ? ' aria-current="page"' : ''}>${esc(title)}</a></li>`;
  return `
    <nav class="side" aria-label="Documentation">
      <details open>
        <summary>All pages</summary>
        <h2>Guides</h2>
        <ul>${GUIDES.map((g) => link(g.id, g.title)).join('')}</ul>
        ${GROUPS.map((g) => `<h2>${esc(g)}</h2><ul>${TOPICS.filter((t) => t.group === g).map((t) => link(t.id, t.title)).join('')}</ul>`).join('')}
      </details>
    </nav>`;
}

function page(o: { id: string; title: string; description: string; main: string; version: string; script?: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)} · ${APP_NAME} documentation</title>
<meta name="description" content="${esc(o.description)}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="docs.css">
</head>
<body>
<a class="skip" href="#main">Skip to the page</a>
<header class="bar">
  <a class="brand" href="index.html" aria-label="${APP_NAME} documentation home">
    <svg viewBox="0 0 22 22" width="26" height="26" aria-hidden="true"><rect x="1" y="1" width="20" height="20" rx="5" fill="#1E1C3B"/><path d="M5.5 15.5V6.5M5.5 15.5h11" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="12" r="1.5" fill="#D23F74"/><circle cx="12.5" cy="9.5" r="1.5" fill="#fff"/><circle cx="15.5" cy="7" r="1.5" fill="#D23F74"/></svg>
    <span><b>${APP_NAME}</b> <small>Documentation</small></span>
  </a>
  <form class="search" action="index.html" role="search">
    <label class="sr" for="q">Search the documentation</label>
    <input id="q" name="q" type="search" placeholder="Search, e.g. EC50 or paired t test" autocomplete="off">
  </form>
  <a class="open" href="../${APP_PATH}">Open ${APP_NAME}</a>
</header>
<div class="frame">
  ${sidebar(o.id)}
  <main id="main" class="paper">
    ${o.main}
  </main>
</div>
<footer class="foot">
  <p>${APP_NAME} ${esc(o.version)}. ${esc(APP_TAGLINE)}, free under the AGPL. <a href="${SOURCE_URL}">Source code</a>.</p>
</footer>
<script>if (matchMedia('(max-width: 860px)').matches) document.querySelector('.side details').removeAttribute('open');</script>
${o.script ? `<script>${o.script}</script>` : ''}
</body>
</html>
`;
}

/** Searches titles first, then keywords and summaries; the same order the in-app Help uses. */
const SEARCH_SCRIPT = (index: string) => `
(function () {
  var pages = ${index};
  var input = document.getElementById('q');
  var out = document.getElementById('results');
  var home = document.getElementById('home');
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function run(q) {
    var words = q.toLowerCase().split(/\\s+/).filter(Boolean);
    if (!words.length) { out.hidden = true; home.hidden = false; return; }
    var hits = pages.map(function (p) {
      var title = p.t.toLowerCase(), rest = (p.k + ' ' + p.s).toLowerCase(), score = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (title.indexOf(w) >= 0) score += title.indexOf(w) === 0 ? 4 : 3;
        else if (rest.indexOf(w) >= 0) score += 1;
        else return null;
      }
      return { p: p, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
    home.hidden = true;
    out.hidden = false;
    out.innerHTML = '<h1>' + (hits.length ? hits.length + ' page' + (hits.length === 1 ? '' : 's') + ' match' + (hits.length === 1 ? 'es' : '') : 'No page matches') + ' \\u201c' + esc(q) + '\\u201d</h1>' +
      (hits.length ? '<div class="cards">' + hits.map(function (h) { return '<a class="card" href="' + h.p.id + '.html"><b>' + esc(h.p.t) + '</b><span>' + esc(h.p.s) + '</span></a>'; }).join('') + '</div>' : '<p>Try fewer words, or the name of a test, such as ANOVA or Mann-Whitney.</p>');
  }
  var q = new URLSearchParams(location.search).get('q') || '';
  input.value = q;
  run(q);
  input.addEventListener('input', function () { run(input.value); history.replaceState(null, '', input.value ? '?q=' + encodeURIComponent(input.value) : location.pathname); });
})();
`;

function homeHtml(): string {
  const groupCards = GROUPS.map((g) => {
    const list = TOPICS.filter((t) => t.group === g);
    return `<section class="group"><h2>${esc(g)}</h2><p class="muted">${esc(GROUP_BLURB[g])}</p><ul>${list
      .map((t) => `<li><a href="${t.id}.html">${esc(t.title)}</a></li>`)
      .join('')}</ul></section>`;
  }).join('');
  return `
    <div id="home">
      <h1>${APP_NAME} documentation</h1>
      <p class="lead">How to enter data, choose and read an analysis, and make figures a journal will take. The same pages open inside the app with F1, so they work offline too.</p>
      <div class="cards guides">${GUIDES.map((g) => `<a class="card" href="${g.id}.html"><b>${esc(g.title)}</b><span>${esc(g.summary)}</span></a>`).join('')}</div>
      <div class="groups">${groupCards}</div>
    </div>
    <div id="results" hidden></div>`;
}

/** Every page of the site, plus its stylesheet. Paths are relative to the docs folder. */
export function buildDocs(version: string): DocFile[] {
  const index = JSON.stringify([
    ...GUIDES.map((g) => ({ id: g.id, t: g.title, s: g.summary, k: '' })),
    ...TOPICS.map((t) => ({ id: t.id, t: t.title, s: t.summary, k: t.keywords ?? '' })),
  ]).replace(/</g, '\\u003c');
  const files: DocFile[] = [
    {
      path: 'index.html',
      html: page({ id: 'index', title: 'Documentation', description: `${APP_NAME} documentation: data tables, analyses, graphs and figures.`, main: homeHtml(), version, script: SEARCH_SCRIPT(index) }),
    },
  ];
  for (const g of GUIDES)
    files.push({ path: `${g.id}.html`, html: page({ id: g.id, title: g.title, description: g.summary, version, main: `<p class="chip"><span class="dot"></span>Guide</p><h1>${esc(g.title)}</h1><p class="lead">${esc(g.summary)}</p>${g.body()}` }) });
  for (const t of TOPICS) files.push({ path: `${t.id}.html`, html: page({ id: t.id, title: t.title, description: t.summary, version, main: topicHtml(t) }) });
  files.push({ path: 'docs.css', html: CSS });
  return files;
}

const CSS = `@font-face{font-family:'Instrument Sans';font-weight:400;font-display:swap;src:url(fonts/instrument-sans-400.woff2) format('woff2')}
@font-face{font-family:'Instrument Sans';font-weight:500;font-display:swap;src:url(fonts/instrument-sans-500.woff2) format('woff2')}
@font-face{font-family:'Instrument Sans';font-weight:600;font-display:swap;src:url(fonts/instrument-sans-600.woff2) format('woff2')}
@font-face{font-family:'Instrument Sans';font-weight:700;font-display:swap;src:url(fonts/instrument-sans-700.woff2) format('woff2')}
:root{--ink:#1e1c3b;--ink-hover:#2a2852;--ink-rule:#3a3868;--ink-fg:#dcdaee;--ink-muted:#b9b6d8;--select:#3b4ba8;--select-strong:#2f3d8f;--select-wash:rgba(59,75,168,.1);--desk:#ecebf3;--paper:#fff;--rule:#dddbe8;--text:#1b1a2e;--muted:#5e5b7a;--ok:#2f7d5b;--ok-wash:#eef8f2;--ok-line:#bfe0cf;--info-wash:#f1f3fc;--info-line:#c9cff0;--shadow:rgba(30,28,59,.08)}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--desk);color:var(--text);font:15px/1.6 'Instrument Sans',system-ui,-apple-system,'Segoe UI',sans-serif}
a{color:var(--select)}a:hover{color:var(--select-strong)}
:focus-visible{outline:2px solid var(--select);outline-offset:2px;border-radius:3px}
.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:8px;z-index:9;background:var(--paper);padding:6px 10px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:20px;height:60px;padding:0 24px;background:var(--paper);border-bottom:1px solid var(--rule)}
.brand{display:flex;align-items:center;gap:10px;color:var(--text);text-decoration:none}
.brand b{font-size:17px;font-weight:700;letter-spacing:-.01em}.brand small{color:var(--muted);font-size:14px;font-weight:500;margin-left:4px}
.search{flex:1;max-width:460px}
.search input{width:100%;height:36px;padding:0 14px;border:1px solid var(--rule);border-radius:999px;background:#f8f7fc;font:inherit;color:var(--text)}
.search input:focus{outline:none;border-color:var(--select);box-shadow:0 0 0 3px var(--select-wash);background:var(--paper)}
.open{margin-left:auto;padding:7px 16px;border-radius:999px;background:var(--select);color:#fff;text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap}
.open:hover{background:var(--select-strong);color:#fff}
.frame{display:grid;grid-template-columns:272px minmax(0,1fr);gap:28px;max-width:1240px;margin:0 auto;padding:28px 24px 12px}
.side{position:sticky;top:84px;align-self:start;max-height:calc(100vh - 104px);overflow:auto;background:var(--ink);color:var(--ink-fg);border-radius:12px;padding:18px 10px 20px}
.side summary{display:none}
.side h2{margin:18px 10px 6px;font-size:12px;font-weight:600;color:var(--ink-muted);letter-spacing:.02em}
.side h2:first-of-type{margin-top:0}
.side ul{list-style:none;margin:0;padding:0}
.side a{display:block;padding:5px 10px;border-radius:6px;color:var(--ink-fg);text-decoration:none;font-size:14px;line-height:1.35}
.side a:hover{background:var(--ink-hover);color:#fff}
.side a[aria-current]{background:#fff;color:var(--ink);font-weight:600}
.paper{background:var(--paper);border:1px solid var(--rule);border-radius:12px;box-shadow:0 1px 2px var(--shadow),0 8px 28px var(--shadow);padding:40px 52px 48px;min-width:0}
.paper>*{max-width:72ch}
h1{margin:6px 0 10px;font-size:32px;line-height:1.15;font-weight:600;letter-spacing:-.02em}
h2{margin:30px 0 8px;font-size:19px;font-weight:600;letter-spacing:-.01em}
h3{margin:0 0 4px;font-size:16px;font-weight:600}
.lead{font-size:18px;line-height:1.5;color:#34324d;margin:0 0 22px}
.muted{color:var(--muted)}
.chip{display:inline-flex;align-items:center;gap:7px;margin:0;padding:3px 11px 3px 9px;border-radius:999px;background:var(--info-wash);border:1px solid var(--info-line);color:var(--select);font-size:13px;font-weight:600}
.chip .dot{width:7px;height:7px;border-radius:50%;background:var(--select)}
.box{margin:26px 0;padding:16px 20px;border-radius:10px;border:1px solid var(--rule)}
.box h2{margin:0 0 6px;font-size:15px}
.box ul{margin:0;padding-left:20px}
.checks{background:var(--ok-wash);border-color:var(--ok-line)}.checks h2{color:var(--ok)}
.defaults{background:var(--info-wash);border-color:var(--info-line)}.defaults h2{color:var(--select)}
.defaults p{margin:0}
.sources li{color:var(--muted);font-size:14px;margin:4px 0}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin:14px 0 8px;max-width:none}
.card{display:flex;flex-direction:column;gap:4px;padding:14px 16px;border:1px solid var(--rule);border-radius:10px;text-decoration:none;color:var(--text);background:var(--paper);transition:border-color .12s,box-shadow .12s}
.card:hover{border-color:var(--select);box-shadow:0 0 0 3px var(--select-wash);color:var(--text)}
.card b{color:var(--select);font-weight:600}.card span{color:var(--muted);font-size:14px;line-height:1.45}
.guides{margin-bottom:34px}
.groups{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px 32px;max-width:none}
.group h2{margin-top:18px}.group p{margin:0 0 6px;font-size:14px}
.group ul{margin:0;padding-left:18px}.group li{margin:3px 0}
.steps{list-style:none;counter-reset:s;padding:0;margin:8px 0 20px}
.steps li{counter-increment:s;position:relative;padding:0 0 18px 48px}
.steps li::before{content:counter(s);position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-weight:600;font-size:14px}
.steps p{margin:0}
.kind h2{margin-top:26px}
.type-list{list-style:none;padding:0;margin:0;border-top:1px solid var(--rule)}
.type-list li{display:grid;grid-template-columns:200px 1fr;gap:16px;padding:9px 0;border-bottom:1px solid var(--rule)}
.type-list span{color:var(--muted)}
.keys{border-collapse:collapse;width:100%}
.keys td{padding:7px 0;border-bottom:1px solid var(--rule);vertical-align:top}
.keys td:first-child{width:40%;white-space:nowrap;padding-right:16px}
kbd{display:inline-block;min-width:24px;padding:1px 7px;border:1px solid var(--rule);border-bottom-width:2px;border-radius:5px;background:#f8f7fc;font:600 13px/1.5 'Instrument Sans',system-ui,sans-serif;text-align:center}
.plus{margin:0 3px;color:var(--muted)}.or{color:var(--muted);font-size:13px;margin:0 4px}
code{font-size:.92em;background:#f4f1fa;padding:1px 5px;border-radius:4px}
.foot{max-width:1240px;margin:0 auto;padding:8px 24px 32px;color:var(--muted);font-size:13px}
@media (max-width:860px){
  .bar{gap:12px;padding:0 14px}.brand small{display:none}.open{padding:6px 12px}
  .frame{grid-template-columns:1fr;padding:14px 12px;gap:14px}
  .side{position:static;max-height:none;padding:8px 10px}
  .side summary{display:block;cursor:pointer;padding:6px 10px;font-weight:600;color:#fff}
  .paper{padding:26px 20px 32px}
  h1{font-size:26px}
  .type-list li{grid-template-columns:1fr;gap:2px}
}
@media (max-width:560px){.search{display:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;
