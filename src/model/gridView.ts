/**
 * How a data table is shown: column widths, number formats, hidden columns and rows, a frozen
 * first column and cell notes. Display only, like a spreadsheet's formatting: the stored values,
 * analyses and graphs never change.
 */
import type { DataTable, GridView, NumberFormat } from './types';

/** The key of a table column: "t" row titles, "x" X, "xe" X error, or the data set id. */
export function colKey(t: DataTable, col: number): string {
  return col === -2 ? 't' : col === -1 ? 'x' : col === -3 ? 'xe' : (t.datasets[col]?.id ?? `?${col}`);
}

/** The key of one grid column, for widths: data set subcolumns are told apart. */
export function widthKey(t: DataTable, col: number, rep: number): string {
  return col >= 0 ? `${colKey(t, col)}:${rep}` : colKey(t, col);
}

/** Change how the table is shown; empty settings are dropped so tables stay small. */
export function setGridView(t: DataTable, patch: Partial<GridView>): DataTable {
  const g: GridView = { ...t.grid, ...patch };
  for (const k of Object.keys(g) as (keyof GridView)[]) {
    const v = g[k];
    if (v === undefined || v === false || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) delete g[k];
  }
  return { ...t, grid: Object.keys(g).length ? g : undefined };
}

/** Keep hidden rows and notes on their rows when rows move: `map` gives each old row's new row, or -1. */
export function remapGridRows(t: DataTable, map: (row: number) => number): DataTable {
  if (!t.grid?.hiddenRows && !t.grid?.notes) return t;
  const hiddenRows = t.grid.hiddenRows?.map(map).filter((r) => r >= 0);
  let notes: Record<string, string> | undefined;
  if (t.grid.notes) {
    notes = {};
    for (const [key, text] of Object.entries(t.grid.notes)) {
      const m = /^(.*):(\d+):(\d+)$/.exec(key);
      if (!m) continue;
      const to = map(Number(m[2]));
      if (to >= 0) notes[`${m[1]}:${to}:${m[3]}`] = text;
    }
  }
  return setGridView(t, { hiddenRows, notes });
}

const MINUS = '−';

/**
 * A number written in a column's format: fixed decimals, percent, scientific (1.23E+04) or with
 * thousands separators. General leaves it as typed.
 */
export function formatNumber(v: number, f: NumberFormat | undefined): string {
  if (!Number.isFinite(v)) return String(v);
  const d = Math.max(0, Math.min(15, f?.decimals ?? 2));
  let s: string;
  switch (f?.kind) {
    case 'fixed':
      s = v.toFixed(d);
      break;
    case 'percent':
      s = `${(v * 100).toFixed(f.decimals ?? 0)}%`;
      break;
    case 'scientific': {
      const [m, e] = v.toExponential(d).split('e');
      const n = Number(e);
      s = `${m}E${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
      break;
    }
    case 'thousands':
      s = v.toLocaleString('en-US', { minimumFractionDigits: f.decimals ?? 0, maximumFractionDigits: f.decimals ?? 0 });
      break;
    default:
      s = String(v);
  }
  return s.replace(/^-/, MINUS);
}

/** The decimals a format shows now, to add or take one away. */
export function shownDecimals(f: NumberFormat | undefined, sample: number[]): number {
  if (f && f.kind !== 'general') return f.decimals ?? (f.kind === 'percent' || f.kind === 'thousands' ? 0 : 2);
  let most = 0;
  for (const v of sample.slice(0, 200)) {
    const m = /\.(\d+)/.exec(String(v));
    if (m) most = Math.max(most, m[1].length);
  }
  return most;
}
