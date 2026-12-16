/**
 * Read and write GraphPad Prism XML project files (.pzfx), data tables only.
 *
 * The layout follows the public, MIT-licensed `pzfx` R package (Yue Jiang), which
 * documents the format from files users exported themselves. No Prism code was used.
 * GraphPad Prism is a trademark of GraphPad Software, LLC. LDGraph is not affiliated.
 */
import type { Cell, DataTable, Project } from '../model/types';
import { newTable, usedRows } from '../model/factory';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function subcolumn(values: Cell[]): string {
  return `<Subcolumn>${values.map((v) => (v === null || v === undefined ? '<d/>' : `<d>${v}</d>`)).join('')}</Subcolumn>`;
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

function tableXml(t: DataTable, i: number): string {
  const rows = usedRows(t);
  const xy = t.kind === 'xy';
  const reps = xy ? t.replicates : 1;
  const parts: string[] = [];
  parts.push(
    `<Table ID="Table${i}" XFormat="${xy ? 'numbers' : 'none'}" YFormat="replicates" Replicates="${reps}" TableType="${xy ? 'XY' : 'OneWay'}" EVFormat="AsteriskAfterNumber">`,
  );
  parts.push(`<Title>${esc(t.name)}</Title>`);
  if (xy) {
    const xs = Array.from({ length: rows }, (_, r) => t.x[r] ?? null);
    parts.push(`<XColumn Width="89" Decimals="${decimals(xs)}" Subcolumns="1"><Title>${esc(t.xTitle)}</Title>${subcolumn(xs)}</XColumn>`);
  }
  for (const ds of t.datasets) {
    const subs: string[] = [];
    const all: Cell[] = [];
    for (let k = 0; k < reps; k++) {
      const col = Array.from({ length: rows }, (_, r) => ds.values[r]?.[k] ?? null);
      all.push(...col);
      subs.push(subcolumn(col));
    }
    parts.push(`<YColumn Width="${89 * reps}" Decimals="${decimals(all)}" Subcolumns="${reps}"><Title>${esc(ds.title)}</Title>${subs.join('')}</YColumn>`);
  }
  parts.push('</Table>');
  return parts.join('\n');
}

export function exportPzfx(p: Project): string {
  const now = new Date().toISOString().replace(/\.\d+Z$/, '+00:00');
  const info = p.info;
  const notes = info.notes
    ? `<Notes><Font Color="#000000" Face="Helvetica">${info.notes.split('\n').map(esc).join('<BR/>')}</Font></Notes>`
    : '<Notes><Font Color="#000000" Face="Helvetica"/></Notes>';
  const tables = p.tables.filter((t) => t.kind === 'xy' || t.kind === 'column');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<GraphPadPrismFile PrismXMLVersion="5.00">',
    `<Created><OriginalVersion CreatedByProgram="LDGraph" CreatedByVersion="0.1" Login="" DateTime="${now}"/></Created>`,
    '<InfoSequence><Ref ID="Info0" Selected="1"/></InfoSequence>',
    `<Info ID="Info0"><Title>${esc(info.title)}</Title>${notes}<Constant><Name>Experimenter</Name><Value>${esc(info.experimenter)}</Value></Constant></Info>`,
    `<TableSequence>${tables.map((_, i) => `<Ref ID="Table${i}"${i === 0 ? ' Selected="1"' : ''}/>`).join('')}</TableSequence>`,
    ...tables.map(tableXml),
    '</GraphPadPrismFile>',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------- Import

export interface PzfxImport {
  tables: DataTable[];
  skipped: string[];
}

const kids = (el: Element, name: string) => Array.from(el.children).filter((c) => c.localName === name);
const kid = (el: Element, name: string) => kids(el, name)[0];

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

/** Parse a .pzfx document. Uses the browser's XML parser. */
export function importPzfx(xml: string): PzfxImport {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This .pzfx file is not valid XML.');
  const root = doc.documentElement;
  if (root.localName !== 'GraphPadPrismFile') throw new Error('This file is not a Prism XML (.pzfx) project.');
  const out: PzfxImport = { tables: [], skipped: [] };
  const tableEls = Array.from(root.children).filter((c) => c.localName === 'Table' || c.localName === 'HugeTable');
  for (const el of tableEls) {
    const name = colTitle(el) || `Table ${out.tables.length + 1}`;
    const type = el.getAttribute('TableType') ?? '';
    const yFormat = el.getAttribute('YFormat') ?? 'replicates';
    if ((type !== 'XY' && type !== 'OneWay') || yFormat !== 'replicates') {
      out.skipped.push(`${name} (${type || 'unknown'} table${yFormat !== 'replicates' ? `, ${yFormat} format` : ''})`);
      continue;
    }
    const ycols = Array.from(el.children).filter((c) => c.localName === 'YColumn' || c.localName === 'YAdvancedColumn');
    const xcol = Array.from(el.children).find((c) => c.localName === 'XColumn' || c.localName === 'XAdvancedColumn');
    if (type === 'XY') {
      const reps = Math.max(1, Number(el.getAttribute('Replicates')) || 1);
      const ySubs = ycols.map((c) => kids(c, 'Subcolumn').map(readSub));
      const xs = xcol ? readSub(kids(xcol, 'Subcolumn')[0]) : [];
      const rows = Math.max(xs.length, ...ySubs.flat().map((s) => s.length));
      const t = newTable('xy', name, { datasets: Math.max(1, ycols.length), replicates: reps, rows });
      t.xTitle = xcol ? colTitle(xcol) || 'X' : 'X';
      t.x = Array.from({ length: rows }, (_, r) => xs[r] ?? null);
      ycols.forEach((c, i) => {
        t.datasets[i].title = colTitle(c) || t.datasets[i].title;
        t.datasets[i].values = Array.from({ length: rows }, (_, r) => Array.from({ length: reps }, (_, k) => ySubs[i][k]?.[r] ?? null));
      });
      out.tables.push(t);
    } else {
      const cols = ycols.map((c) => readSub(kids(c, 'Subcolumn')[0] ?? c));
      const rows = Math.max(0, ...cols.map((c) => c.length));
      const t = newTable('column', name, { datasets: Math.max(1, ycols.length), rows });
      ycols.forEach((c, i) => {
        t.datasets[i].title = colTitle(c) || t.datasets[i].title;
        t.datasets[i].values = Array.from({ length: rows }, (_, r) => [cols[i][r] ?? null]);
      });
      out.tables.push(t);
    }
  }
  return out;
}
