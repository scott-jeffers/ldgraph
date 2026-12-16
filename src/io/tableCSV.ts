import type { DataTable } from '../model/types';
import { KINDS } from '../model/kinds';
import { letter, usedRows } from '../model/factory';
import { isSummary, Y_FORMATS } from '../model/summary';

function field(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * A data table as rows of text: one header row, then one row per table row.
 * Replicate and summary subcolumns get their own columns ("Control: Y1",
 * "Control: SD"). Values are written as entered, excluded ones included.
 */
export function tableRows(t: DataTable): string[][] {
  const info = KINDS[t.kind];
  const fmt = isSummary(t) ? Y_FORMATS[t.yFormat as Exclude<typeof t.yFormat, 'replicates' | undefined>] : null;
  const head: string[] = [];
  if (info.hasRowTitles) head.push(t.xTitle || 'Row');
  if (info.hasX) head.push(t.xTitle || 'X');
  if (t.xErr) head.push(`${t.xTitle || 'X'} error`);
  t.datasets.forEach((d, i) => {
    const name = d.title || `${info.setWord} ${letter(i)}`;
    for (let k = 0; k < t.replicates; k++) {
      const sub = fmt ? fmt.subs[k] : t.replicates > 1 ? `${info.subWord || 'Rep '}${k + 1}` : '';
      head.push(sub ? `${name}: ${sub}` : name);
    }
  });
  const lines = [head];
  for (let r = 0; r < usedRows(t); r++) {
    const row: string[] = [];
    if (info.hasRowTitles) row.push(t.rowTitles?.[r] ?? '');
    if (info.hasX) row.push(t.x[r] == null ? '' : String(t.x[r]));
    if (t.xErr) row.push(t.xErr[r] == null ? '' : String(t.xErr[r]));
    for (const d of t.datasets) for (let k = 0; k < t.replicates; k++) row.push(d.values[r]?.[k] == null ? '' : String(d.values[r][k]));
    lines.push(row);
  }
  return lines;
}

/** A data table as CSV (RFC 4180), laid out as tableRows describes. */
export function tableCSV(t: DataTable): string {
  return tableRows(t).map((r) => r.map(field).join(',')).join('\r\n') + '\r\n';
}
