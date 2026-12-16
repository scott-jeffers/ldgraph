// CSV and tab-separated text as a data table. The first row holds column titles.
// A first column titled like an X variable (time, dose, concentration…) makes an
// XY table; otherwise each column becomes a group in a Column table.

import { newTable } from '../model/factory';
import { uid } from '../model/ids';
import type { Cell, DataTable } from '../model/types';

/** Split delimited text into rows of fields, honoring quoted fields (RFC 4180). */
export function parseDelimited(text: string): string[][] {
  const firstLine = text.slice(0, text.indexOf('\n') >= 0 ? text.indexOf('\n') : text.length);
  const delim = firstLine.includes('\t') ? '\t' : firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delim) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const X_TITLE = /^(x|time|t|dose|conc|concentration|day|days|hour|hours|hr|min|minutes|sec|seconds|week|weeks|age|log ?dose|log ?conc)\b/i;

function num(s: string | undefined): Cell {
  if (s === undefined) return null;
  const t = s.trim().replace(/,(?=\d{3}\b)/g, '');
  if (t === '') return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** A data table from delimited text, named after the file. */
export function tableFromDelimited(text: string, name: string): DataTable | null {
  return tableFromRows(parseDelimited(text), name);
}

/** A data table from rows of text fields (a CSV file or a spreadsheet sheet). */
export function tableFromRows(rows: string[][], name: string): DataTable | null {
  rows = rows.filter((r) => r.some((f) => f.trim() !== ''));
  if (rows.length < 1) return null;
  const width = Math.max(...rows.map((r) => r.length));
  const headerIsText = rows[0].some((f) => f.trim() !== '' && num(f) === null);
  const titles = headerIsText ? rows[0] : Array.from({ length: width }, (_, i) => String.fromCharCode(65 + (i % 26)));
  const body = headerIsText ? rows.slice(1) : rows;
  if (!body.length) return null;
  const xy = width >= 2 && headerIsText && X_TITLE.test(titles[0].trim());
  const cols = xy ? titles.slice(1) : titles;
  const t = newTable(xy ? 'xy' : 'column', name, { datasets: cols.length, replicates: 1, rows: body.length });
  if (xy) {
    t.xTitle = titles[0].trim();
    t.x = body.map((r) => num(r[0]));
  }
  const off = xy ? 1 : 0;
  t.datasets = cols.map((title, j) => ({
    id: uid('ds'),
    title: title.trim() || String.fromCharCode(65 + (j % 26)),
    values: body.map((r) => [num(r[j + off])]),
  }));
  return t;
}
