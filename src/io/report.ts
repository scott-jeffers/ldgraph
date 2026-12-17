/**
 * Reports: a document put together from the project, block by block (headings, text, data
 * tables, results, graphs and layouts), that stays live: every block is drawn from the
 * project as it is now. Exported as a PDF (through the browser's print), a Word document
 * or a standalone HTML file. Built entirely in the browser; nothing is uploaded.
 */
import type { Project, Report, ReportBlock } from '../model/types';
import { runCached as runAnalysis } from '../analysis/cache';
import { analysisDef } from '../analysis/registry';
import { uid } from '../model/ids';
import { KINDS } from '../model/kinds';
import { APP_NAME } from '../brand';
import { msg } from '../i18n';
import { download, safeName } from '../graph/exportGraph';
import { PRINT_CSS, printHtml, tabHtml, xml } from './exportResults';
import { dataHtml, graphSvgHtml } from './projectReport';
import { tableCSV } from './tableCSV';

export type ReportTemplate = 'full' | 'results' | 'figures' | 'methods' | 'blank';

export const REPORT_TEMPLATES: { id: ReportTemplate; label: string; about: string }[] = [
  { id: 'full', label: msg('Whole project'), about: msg('Project info, then each data table with its graphs and results.') },
  { id: 'results', label: msg('Results and graphs'), about: msg('Each analysis with the graphs of its table, without the data.') },
  { id: 'figures', label: msg('Figures'), about: msg('Every layout, then every graph, one after another.') },
  { id: 'methods', label: msg('Methods and results'), about: msg('Headings for Methods, Results and Figures, with the analyses and graphs placed under them and room to write.') },
  { id: 'blank', label: msg('Blank'), about: msg('A title and nothing else. Add parts yourself.') },
];

const b = (kind: ReportBlock['kind'], extra: Partial<ReportBlock> = {}): ReportBlock => ({ id: uid('rb'), kind, ...extra });

/** The blocks a new report starts with. */
export function templateBlocks(p: Project, tpl: ReportTemplate): ReportBlock[] {
  const title = p.info.title || 'Report';
  switch (tpl) {
    case 'full':
      return [
        b('info'),
        ...p.tables.flatMap((t) => [
          b('heading', { text: t.name }),
          b('table', { ref: t.id }),
          ...p.graphs.filter((g) => g.tableId === t.id).map((g) => b('graph', { ref: g.id })),
          ...p.analyses.filter((a) => a.tableId === t.id).map((a) => b('results', { ref: a.id })),
        ]),
      ];
    case 'results':
      return [
        b('heading', { text: title }),
        ...p.tables.flatMap((t) => {
          const as = p.analyses.filter((a) => a.tableId === t.id);
          if (!as.length) return [];
          return [b('heading', { text: t.name }), ...as.map((a) => b('results', { ref: a.id })), ...p.graphs.filter((g) => g.tableId === t.id).map((g) => b('graph', { ref: g.id }))];
        }),
      ];
    case 'figures':
      return [b('heading', { text: title }), ...(p.layouts ?? []).map((l) => b('layout', { ref: l.id })), ...p.graphs.map((g) => b('graph', { ref: g.id }))];
    case 'methods':
      return [
        b('heading', { text: title }),
        b('heading', { text: 'Methods' }),
        b('text', { text: methodsText(p) }),
        b('heading', { text: 'Results' }),
        ...p.analyses.map((a) => b('results', { ref: a.id })),
        b('pagebreak'),
        b('heading', { text: 'Figures' }),
        ...(p.layouts ?? []).map((l) => b('layout', { ref: l.id })),
        ...((p.layouts ?? []).length ? [] : p.graphs.map((g) => b('graph', { ref: g.id }))),
      ];
    case 'blank':
      return [b('heading', { text: title })];
  }
}

/** A starting sentence per analysis, naming the test; the person edits it. */
function methodsText(p: Project): string {
  const names = [...new Set(p.analyses.map((a) => {
    const t = p.tables.find((x) => x.id === a.tableId);
    return analysisDef(a.type, t?.kind).name.replace(/ \(.*\)$/, '');
  }))];
  const tests = names.length ? `Data were analysed with ${names.join(', ')} in ${APP_NAME}.` : `Data were analysed in ${APP_NAME}.`;
  return `${tests} P values are two-tailed, and confidence intervals are 95%.`;
}

export function newReport(p: Project, tpl: ReportTemplate): Report {
  const n = (p.reports?.length ?? 0) + 1;
  return { id: uid('rep'), name: tpl === 'blank' ? `Report ${n}` : `${REPORT_TEMPLATES.find((x) => x.id === tpl)!.label} report${n > 1 ? ` ${n}` : ''}`, blocks: templateBlocks(p, tpl) };
}

/** A short name for a block, for the list beside the preview. */
export function blockName(p: Project, blk: ReportBlock): string {
  switch (blk.kind) {
    case 'heading':
    case 'text':
      return (blk.text ?? '').split('\n')[0].slice(0, 60) || '…';
    case 'info':
      return p.info.title || 'Project info';
    case 'table':
      return p.tables.find((t) => t.id === blk.ref)?.name ?? 'A data table that was deleted';
    case 'results':
      return p.analyses.find((a) => a.id === blk.ref)?.name ?? 'Results that were deleted';
    case 'graph':
      return p.graphs.find((g) => g.id === blk.ref)?.name ?? 'A graph that was deleted';
    case 'layout':
      return (p.layouts ?? []).find((l) => l.id === blk.ref)?.name ?? 'A layout that was deleted';
    case 'pagebreak':
      return 'Page break';
  }
}

/** Draws a layout to SVG markup; passed in so this module doesn't depend on the layout view. */
export type LayoutDrawer = (p: Project, layoutId: string) => string;

function blockHtml(p: Project, blk: ReportBlock, drawLayout?: LayoutDrawer): string {
  switch (blk.kind) {
    case 'heading':
      return `<h1>${xml(blk.text ?? '')}</h1>`;
    case 'text':
      return (blk.text ?? '')
        .split(/\n{2,}/)
        .map((para) => `<p class="text">${xml(para).replace(/\n/g, '<br>')}</p>`)
        .join('');
    case 'info': {
      const i = p.info;
      return `<section class="cover"><h1 class="title">${xml(i.title || 'Untitled project')}</h1>${i.experimenter ? `<p class="sub">${xml(i.experimenter)}</p>` : ''}${i.notes ? `<p class="text">${xml(i.notes).replace(/\n/g, '<br>')}</p>` : ''}</section>`;
    }
    case 'table': {
      const t = p.tables.find((x) => x.id === blk.ref);
      return t ? `<h2>${xml(t.name)}</h2><p class="sub">${xml(KINDS[t.kind].name)} table</p>${dataHtml(tableCSV(t))}` : '';
    }
    case 'results': {
      const a = p.analyses.find((x) => x.id === blk.ref);
      const t = a && p.tables.find((x) => x.id === a.tableId);
      if (!a || !t) return '';
      const out = runAnalysis(a, t);
      const corner = analysisDef(a.type, t.kind).name.replace(/ \(.*\)$/, '');
      return `<div class="analysis"><h2>${xml(a.name)}</h2>${
        out.error ? `<p class="err">${xml(out.error)}</p>` : `${out.summary ? `<p class="sum">${xml(out.summary)}</p>` : ''}${out.tabs.map((tab) => tabHtml(tab, corner).replace('<h2>', '<h3>').replace('</h2>', '</h3>')).join('')}`
      }</div>`;
    }
    case 'graph':
      return blk.ref && p.graphs.some((g) => g.id === blk.ref) ? graphSvgHtml(p, blk.ref) : "";
    case 'layout': {
      const l = (p.layouts ?? []).find((x) => x.id === blk.ref);
      if (!l || !drawLayout) return '';
      try {
        return `<figure class="layout"><h3>${xml(l.name)}</h3>${drawLayout(p, l.id)}</figure>`;
      } catch {
        return `<figure><h3>${xml(l.name)}</h3><p class="err">This layout could not be drawn.</p></figure>`;
      }
    }
    case 'pagebreak':
      return '<div class="pagebreak"></div>';
  }
}

const REPORT_CSS = `
${PRINT_CSS}
.title { font-size: 20pt; margin-top: 30mm; }
.text { white-space: normal; margin: 6pt 0; line-height: 1.45; }
h1 { break-after: avoid; }
h3 { font-size: 10pt; margin: 10pt 0 3pt; break-after: avoid; }
.analysis { margin-top: 14pt; }
.analysis > h2 { font-size: 12pt; }
table.data { width: auto; font-size: 8.5pt; }
table.data td { text-align: right; }
figure { margin: 12pt 0; break-inside: avoid; }
figure svg { max-width: 100%; height: auto; }
.note { color: #5e5b7a; font-size: 8pt; }
.pagebreak { break-after: page; height: 0; }
@media screen { body { padding: 16mm 18mm; } .pagebreak { border-top: 1px dashed #c3c1d6; margin: 14pt -18mm; } }
`;

/** The report as one self-contained HTML document. */
export function reportHtml(p: Project, r: Report, drawLayout?: LayoutDrawer): string {
  const when = new Date().toLocaleString();
  const body = r.blocks.map((blk) => blockHtml(p, blk, drawLayout)).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${xml(r.name)}</title><style>${REPORT_CSS}</style></head><body>${body}<footer>${xml(APP_NAME)} ${xml(__APP_VERSION__)}. ${xml(when)}. All P values are two-tailed.</footer></body></html>`;
}

export function printReport(p: Project, r: Report, drawLayout?: LayoutDrawer) {
  printHtml(reportHtml(p, r, drawLayout));
}

export function downloadReportHtml(p: Project, r: Report, drawLayout?: LayoutDrawer) {
  download(`${safeName(r.name)}.html`, new Blob([reportHtml(p, r, drawLayout)], { type: 'text/html;charset=utf-8' }));
}

/** Each outermost <svg>…</svg> in the markup; layouts nest one SVG per panel inside theirs. */
export function outerSvgs(html: string): string[] {
  const out: string[] = [];
  const tag = /<(\/?)svg\b[^>]*?(\/?)>/g;
  let depth = 0;
  let start = -1;
  for (let m; (m = tag.exec(html)); ) {
    if (m[1]) {
      if (depth > 0 && --depth === 0) out.push(html.slice(start, m.index + m[0].length));
    } else if (!m[2]) {
      if (depth++ === 0) start = m.index;
    }
  }
  return out;
}

/**
 * A Word document: HTML in the form Word opens and saves as .doc. Graphs are drawn as PNG
 * pictures, since Word doesn't read SVG inside HTML; `toPng` turns each SVG into a data URL.
 */
export async function downloadReportWord(p: Project, r: Report, toPng: (svg: string) => Promise<string>, drawLayout?: LayoutDrawer) {
  let html = reportHtml(p, r, drawLayout);
  const svgs = outerSvgs(html);
  for (const svg of svgs) {
    try {
      const w = /width="([\d.]+)/.exec(svg)?.[1];
      const png = await toPng(svg);
      html = html.replace(svg, `<img src="${png}"${w ? ` width="${Math.round(+w)}"` : ''}>`);
    } catch {
      html = html.replace(svg, '<p class="err">This graph could not be drawn.</p>');
    }
  }
  const doc = html
    .replace('<html lang="en">', '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">')
    .replace('<head>', '<head><meta name="ProgId" content="Word.Document"><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->');
  download(`${safeName(r.name)}.doc`, new Blob(['\ufeff', doc], { type: 'application/msword' }));
}
