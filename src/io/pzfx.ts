/**
 * Read and write .pzfx XML files, data tables only.
 *
 * The layout follows the public, MIT-licensed `pzfx` R package (Yue Jiang), which
 * documents the format from openly shared files.
 */
import type { Cell, DataTable, Project, YFormat } from '../model/types';
import { isSummary, SUMMARY_KINDS, summaryWidth } from '../model/summary';
import { newTable, usedRows } from '../model/factory';
import { KINDS } from '../model/kinds';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** One subcolumn. Excluded values carry Excluded="1", as in openly shared files. */
function subcolumn(values: Cell[], excluded?: (boolean | undefined)[]): string {
  return `<Subcolumn>${values.map((v, r) => (v === null || v === undefined ? '<d/>' : excluded?.[r] ? `<d Excluded="1">${v}</d>` : `<d>${v}</d>`)).join('')}</Subcolumn>`;
}

function decimals(values: Cell[]): number {
  let d = 0;
  for (const v of values) {
    if (v === null) continue;
    const s = String(v);
    const i = s.indexOf('.');
    if (i >= 0 && !s.includes('e')) d = Math.max(d, s.length - i - 1);
  }
  return Math.min(d, 9);
}

/** The XML name for each table type LDGraph can write. Multiple-variable and nested tables have no XML form. */
const XML_TYPE: Partial<Record<DataTable['kind'], string>> = {
  xy: 'XY',
  column: 'OneWay',
  grouped: 'TwoWay',
  contingency: 'Contingency',
  survival: 'Survival',
  parts: 'PartsOfWhole',
};

/** The XML names for the summary entry formats, both ways. */
const XML_YFORMAT: Record<Exclude<YFormat, 'replicates'>, string> = {
  sdn: 'SDN',
  semn: 'SEN',
  cvn: 'CVN',
  sd: 'SD',
  sem: 'SE',
  cv: 'CV',
  pm: 'low-high',
  ul: 'upper-lower-limits',
};
const FROM_XML_YFORMAT = Object.fromEntries(Object.entries(XML_YFORMAT).map(([k, v]) => [v, k])) as Record<string, Exclude<YFormat, 'replicates'>>;

function tableXml(t: DataTable, i: number): string {
  const rows = usedRows(t);
  const info = KINDS[t.kind];
  const summary = isSummary(t);
  const reps = info.allowReps || summary ? t.replicates : 1;
  const parts: string[] = [];
  // Column (one-way), contingency and survival tables carry no YFormat in openly shared files.
  const yFormat =
    t.kind === 'contingency' || t.kind === 'survival' || (t.kind === 'column' && !summary)
      ? ''
      : summary
        ? ` YFormat="${XML_YFORMAT[t.yFormat as Exclude<YFormat, 'replicates'>]}"`
        : ` YFormat="replicates" Replicates="${reps}"`;
  parts.push(`<Table ID="Table${i}" XFormat="${info.hasX ? 'numbers' : 'none'}"${yFormat} TableType="${XML_TYPE[t.kind]}" EVFormat="AsteriskAfterNumber">`);
  parts.push(`<Title>${esc(t.name)}</Title>`);
  if (info.hasRowTitles) {
    const titles = Array.from({ length: rows }, (_, r) => t.rowTitles?.[r] ?? '');
    parts.push(`<RowTitlesColumn Width="120"><Subcolumn>${titles.map((v) => (v ? `<d>${esc(v)}</d>` : '<d/>')).join('')}</Subcolumn></RowTitlesColumn>`);
  }
  if (info.hasX) {
    const xs = Array.from({ length: rows }, (_, r) => t.x[r] ?? null);
    parts.push(`<XColumn Width="89" Decimals="${decimals(xs)}" Subcolumns="1"><Title>${esc(t.xTitle)}</Title>${subcolumn(xs)}</XColumn>`);
    // Shared XY files repeat the X values in an advanced X column right after the X column.
    if (t.kind === 'xy') parts.push(`<XAdvancedColumn Version="1" Width="89" Decimals="${decimals(xs)}" Subcolumns="1"><Title>${esc(t.xTitle)}</Title>${subcolumn(xs)}</XAdvancedColumn>`);
  }
  for (const ds of t.datasets) {
    const subs: string[] = [];
    const all: Cell[] = [];
    for (let k = 0; k < reps; k++) {
      const col = Array.from({ length: rows }, (_, r) => ds.values[r]?.[k] ?? null);
      all.push(...col);
      subs.push(subcolumn(col, Array.from({ length: rows }, (_, r) => ds.excluded?.[r]?.[k])));
    }
    parts.push(`<YColumn Width="${89 * reps}" Decimals="${decimals(all)}" Subcolumns="${reps}"><Title>${esc(ds.title)}</Title>${subs.join('')}</YColumn>`);
  }
  parts.push('</Table>');
  return parts.join('\n');
}

/** Tables that can't be written as .pzfx (multiple variables, nested). */
export function pzfxUnsupported(p: Project): DataTable[] {
  return p.tables.filter((t) => !XML_TYPE[t.kind]);
}

export function exportPzfx(p: Project): string {
  const now = new Date().toISOString().replace(/\.\d+Z$/, '+00:00');
  const info = p.info;
  const notes = info.notes
    ? `<Notes><Font Color="#000000" Face="Helvetica">${info.notes.split('\n').map(esc).join('<BR/>')}</Font></Notes>`
    : '<Notes><Font Color="#000000" Face="Helvetica"/></Notes>';
  const tables = p.tables.filter((t) => XML_TYPE[t.kind]);
  // The standard project-info constants, in the order shared files list them.
  const constant = (name: string, value = '') => `<Constant><Name>${name}</Name>${value ? `<Value>${esc(value)}</Value>` : '<Value/>'}</Constant>`;
  const constants = [
    constant('Experiment Date', now.slice(0, 10)),
    constant('Experiment ID'),
    constant('Notebook ID'),
    constant('Project'),
    constant('Experimenter', info.experimenter),
    constant('Protocol'),
  ].join('');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<GraphPadPrismFile xmlns="http://graphpad.com/prism/Prism.htm" PrismXMLVersion="5.00">',
    `<Created><OriginalVersion CreatedByProgram="LDGraph" CreatedByVersion="0.1" Login="" DateTime="${now}"/></Created>`,
    '<InfoSequence><Ref ID="Info0" Selected="1"/></InfoSequence>',
    `<Info ID="Info0"><Title>${esc(info.title)}</Title>${notes}${constants}</Info>`,
    `<TableSequence Selected="1">${tables.map((_, i) => `<Ref ID="Table${i}"${i === 0 ? ' Selected="1"' : ''}/>`).join('')}</TableSequence>`,
    ...tables.map(tableXml),
    '</GraphPadPrismFile>',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------- Import

export interface PzfxImport {
  tables: DataTable[];
  skipped: string[];
  /**
   * Graphs the file names, when it lists them in a readable form: each one's title, the table
   * it draws and which of that table's data sets it shows. Without this, every table gets one graph.
   */
  graphs?: { title: string; table: number; dataSets: number[] }[];
}

const kids = (el: Element, name: string) => Array.from(el.children).filter((c) => c.localName === name);
const kid = (el: Element, name: string) => kids(el, name)[0];

/** Rows marked Excluded="1" in a subcolumn. */
function readExcluded(sub: Element): boolean[] {
  return kids(sub, 'd').map((d) => d.getAttribute('Excluded') === '1' && !!(d.textContent ?? '').trim());
}

function readSub(sub: Element): Cell[] {
  return kids(sub, 'd').map((d) => {
    const t = (d.textContent ?? '').trim();
    if (!t) return null;
    const n = Number(t.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  });
}

function colTitle(col: Element) {
  const t = kid(col, 'Title');
  return (t?.textContent ?? '').trim();
}

const FROM_XML: Record<string, DataTable['kind']> = {
  XY: 'xy',
  OneWay: 'column',
  TwoWay: 'grouped',
  Contingency: 'contingency',
  Survival: 'survival',
  PartsOfWhole: 'parts',
};

function readTitles(sub: Element): string[] {
  return kids(sub, 'd').map((d) => (d.textContent ?? '').trim());
}

/** Parse a .pzfx document. Uses the browser's XML parser. */
export function importPzfx(xml: string): PzfxImport {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This .pzfx file is not valid XML.');
  // Some files wrap the project inside an XSL stylesheet; look for it one level down.
  const top = doc.documentElement;
  const root = top.localName === 'GraphPadPrismFile' ? top : (Array.from(top.children).find((c) => c.localName === 'GraphPadPrismFile') ?? top);
  if (root.localName !== 'GraphPadPrismFile') throw new Error('This file is not a .pzfx project LDGraph can read.');
  const out: PzfxImport = { tables: [], skipped: [] };
  const tableEls = Array.from(root.children).filter((c) => c.localName === 'Table' || c.localName === 'HugeTable');
  for (const el of tableEls) {
    const name = colTitle(el) || `Table ${out.tables.length + 1}`;
    const type = el.getAttribute('TableType') ?? '';
    const yFormat = el.getAttribute('YFormat') ?? 'replicates';
    const kind = FROM_XML[type];
    const summaryFormat = FROM_XML_YFORMAT[yFormat];
    if (!kind || (yFormat !== 'replicates' && !(summaryFormat && SUMMARY_KINDS.includes(kind)))) {
      out.skipped.push(`${name} (${type || 'unknown'} table${yFormat !== 'replicates' ? ` entered as ${yFormat}` : ''})`);
      continue;
    }
    const info = KINDS[kind];
    const ycols = Array.from(el.children).filter((c) => c.localName === 'YColumn' || c.localName === 'YAdvancedColumn');
    const xcol = Array.from(el.children).find((c) => c.localName === 'XColumn') ?? Array.from(el.children).find((c) => c.localName === 'XAdvancedColumn');
    const rowCol = Array.from(el.children).find((c) => c.localName === 'RowTitlesColumn');
    const reps = summaryFormat ? summaryWidth(summaryFormat) : info.allowReps ? Math.max(1, Number(el.getAttribute('Replicates')) || 1) : 1;
    const ySubs = ycols.map((c) => {
      const subs = kids(c, 'Subcolumn').map(readSub);
      return subs.length ? subs : [readSub(c)];
    });
    const yEx = ycols.map((c) => {
      const subs = kids(c, 'Subcolumn').map(readExcluded);
      return subs.length ? subs : [readExcluded(c)];
    });
    const xs = info.hasX && xcol && kids(xcol, 'Subcolumn')[0] ? readSub(kids(xcol, 'Subcolumn')[0]) : [];
    const titles = rowCol && kids(rowCol, 'Subcolumn')[0] ? readTitles(kids(rowCol, 'Subcolumn')[0]) : [];
    const rows = Math.max(xs.length, info.hasRowTitles ? titles.length : 0, ...ySubs.flat().map((s) => s.length));
    const t = newTable(kind, name, { datasets: Math.max(1, ycols.length), replicates: reps, rows, yFormat: summaryFormat });
    if (info.hasX) {
      t.xTitle = (xcol && colTitle(xcol)) || t.xTitle;
      t.x = Array.from({ length: rows }, (_, r) => xs[r] ?? null);
    }
    if (info.hasRowTitles) t.rowTitles = Array.from({ length: rows }, (_, r) => titles[r] ?? '');
    ycols.forEach((c, i) => {
      t.datasets[i].title = colTitle(c) || t.datasets[i].title;
      t.datasets[i].values = Array.from({ length: rows }, (_, r) => Array.from({ length: reps }, (_, k) => ySubs[i][k]?.[r] ?? null));
      if (yEx[i].some((sub) => sub.some(Boolean)))
        t.datasets[i].excluded = Array.from({ length: rows }, (_, r) => Array.from({ length: reps }, (_, k) => !!yEx[i][k]?.[r]));
    });
    out.tables.push(t);
  }
  return out;
}
