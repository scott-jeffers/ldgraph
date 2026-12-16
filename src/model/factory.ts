import type { Cell, DataSet, DataTable, Graph, GraphOptions, Project, TableKind, YFormat } from './types';
import { SUMMARY_KINDS, summaryWidth } from './summary';
import { uid } from './ids';
import { KINDS } from './kinds';

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function letter(i: number): string {
  return i < 26 ? LETTERS[i] : LETTERS[Math.floor(i / 26) - 1] + LETTERS[i % 26];
}

export function emptyDataSet(index: number, rows: number, reps: number): DataSet {
  return {
    id: uid('ds'),
    title: `Data set ${letter(index)}`,
    values: Array.from({ length: rows }, () => Array.from({ length: reps }, () => null as Cell)),
  };
}

export function newTable(kind: TableKind, name: string, opts: { datasets?: number; replicates?: number; rows?: number; yFormat?: YFormat } = {}): DataTable {
  const info = KINDS[kind];
  const summary = opts.yFormat && opts.yFormat !== 'replicates' && SUMMARY_KINDS.includes(kind);
  const reps = summary ? summaryWidth(opts.yFormat!) : info.allowReps ? Math.max(1, opts.replicates ?? info.defaultReps) : 1;
  const rows = opts.rows ?? 0;
  const n = opts.datasets ?? info.defaultSets;
  const t: DataTable = {
    id: uid('tbl'),
    name,
    kind,
    replicates: reps,
    xTitle: info.defaultXTitle || 'X',
    x: Array.from({ length: rows }, () => null),
    datasets: Array.from({ length: n }, (_, i) => emptyDataSet(i, rows, reps)),
  };
  if (info.hasRowTitles) t.rowTitles = Array.from({ length: rows }, () => '');
  if (summary) t.yFormat = opts.yFormat;
  return t;
}

/** True when every X is positive and X covers at least three powers of ten, as in a dose-response series. */
function spansDecades(t: DataTable): boolean {
  const xs = t.x.filter((v): v is number => v !== null);
  if (xs.length < 3 || xs.some((v) => v <= 0)) return false;
  return Math.max(...xs) / Math.min(...xs) >= 1000;
}

/** Extra width for an XY graph's legend, so long data set names don't squeeze the plot. */
function legendMm(t: DataTable): number {
  if (t.datasets.length < 2) return 0;
  const longest = Math.max(...t.datasets.map((d) => d.title.length));
  return Math.min(45, Math.max(0, Math.round(longest * 1.6 - 12)));
}

export function defaultGraphOptions(table: DataTable): GraphOptions {
  const k = table.kind;
  const columnLike = k === 'column' || k === 'multi' || k === 'nested';
  return {
    style: columnLike ? (table.yFormat && table.yFormat !== 'replicates' ? 'bar' : 'scatter') : k === 'grouped' || k === 'contingency' ? 'bar' : k === 'parts' ? 'donut' : 'points-line',
    errorBar: k === 'xy' ? 'sem' : k === 'contingency' ? 'none' : 'sd',
    showPoints: k !== 'contingency',
    title: table.name,
    xTitle: k === 'xy' || k === 'survival' || k === 'grouped' ? table.xTitle : '',
    yTitle: k === 'survival' ? 'Percent survival' : k === 'contingency' ? 'Number of subjects' : '',
    palette: 'stain',
    comparisonsFrom: null,
    showNs: false,
    fitFrom: null,
    widthMm: columnLike ? 70 : k === 'parts' ? 90 : 85 + legendMm(table),
    heightMm: 65,
    yFromZero: columnLike || k === 'grouped' || k === 'contingency' || k === 'survival',
    xLog: table.kind === 'xy' && spansDecades(table),
  };
}

export function newGraph(table: DataTable): Graph {
  return { id: uid('gr'), name: table.name, tableId: table.id, options: defaultGraphOptions(table) };
}

export function emptyProject(): Project {
  return {
    format: 'ldgraph-project',
    version: 1,
    info: { title: 'Untitled project', experimenter: '', notes: '' },
    tables: [],
    analyses: [],
    graphs: [],
  };
}

/** Number of rows actually used by a table (last row with any value). */
export function usedRows(t: DataTable): number {
  let n = 0;
  t.x.forEach((v, i) => {
    if (v !== null) n = Math.max(n, i + 1);
  });
  t.rowTitles?.forEach((v, i) => {
    if (v) n = Math.max(n, i + 1);
  });
  for (const ds of t.datasets) {
    ds.values.forEach((row, i) => {
      if (row.some((v) => v !== null)) n = Math.max(n, i + 1);
    });
  }
  return n;
}

/** All Y values of a data set, flattened (replicates included), blanks removed later. */
export function flatValues(ds: DataSet): Cell[] {
  return ds.values.flat();
}
