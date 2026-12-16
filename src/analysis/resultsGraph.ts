/**
 * Graphs of results: one number from a results table (a best-fit value, a mean difference,
 * a ratio), for every data set, drawn with its 95% CI when the results give one. The graph
 * reads the results each time it is drawn, so it follows the data like any other graph.
 *
 * The pick is kept by the English section and row labels, which stay the same when the data
 * changes, rather than by position.
 */
import type { AnalysisOutput, KVRow, ResultTab } from './output';
import type { Analysis, DataTable, Graph, ResultsPick } from '../model/types';
import { resultNumber } from '../model/reuse';
import { useStore } from '../model/store';
import { uid } from '../model/ids';
import { defaultGraphOptions } from '../model/factory';

/** A range written in a results cell: "9253 to 10731". */
export function resultRange(s: string | undefined): [number, number] | null {
  const m = s?.split(/\s+to\s+/);
  if (!m || m.length !== 2) return null;
  const a = resultNumber(m[0]);
  const b = resultNumber(m[1]);
  return a === null || b === null ? null : [Math.min(a, b), Math.max(a, b)];
}

/** Each row's section heading, by row index. */
function sections(tab: ResultTab): string[] {
  let cur = '';
  return tab.rows.map((r) => (r.section ? (cur = r.label) : cur));
}

/** Rows that can be graphed: not headings, with a plain number in at least one column. */
export function graphableRow(tab: ResultTab, row: KVRow): boolean {
  return !row.section && !!tab.columns?.length && !!row.values?.some((v) => resultNumber(v) !== null);
}

/** The pick for a row of a results table. */
export function pickFor(analysisId: string, tab: ResultTab, rowIndex: number): ResultsPick {
  return { analysisId, tab: tab.name, section: sections(tab)[rowIndex] ?? '', row: tab.rows[rowIndex].label };
}

/** The picked row, and the confidence interval row that goes with it, if any. */
export function findPick(out: AnalysisOutput | null | undefined, pick: ResultsPick): { tab: ResultTab; row: KVRow; ci?: KVRow; ciName?: string } | null {
  const tab = out?.tabs.find((t) => t.name === pick.tab) ?? out?.tabs[0];
  if (!tab) return null;
  const secs = sections(tab);
  const i = tab.rows.findIndex((r, k) => !r.section && r.label === pick.row && secs[k] === pick.section);
  const at = i >= 0 ? i : tab.rows.findIndex((r) => !r.section && r.label === pick.row);
  if (at < 0) return null;
  // The first section after the value's own whose name starts "95% CI" (or another level) and
  // holds a row of the same name, as best-fit values, differences and ratios are laid out.
  let ciName: string | undefined;
  const ci = tab.rows.find((r, k) => {
    if (r.section || r.label !== pick.row || k === at) return false;
    const sec = secs[k];
    if (!/^\d+(\.\d+)?% CI/.test(sec) || !r.values?.some((v) => resultRange(v))) return false;
    ciName = sec.replace(/\s*\(.*\)$/, '');
    return true;
  });
  return { tab, row: tab.rows[at], ci, ciName };
}

/**
 * The table a results graph draws: a Column table with one data set per results column. With a
 * CI the cells hold the value and its limits (as "mean with upper and lower limits"); without,
 * the value alone.
 */
export function resultsTable(out: AnalysisOutput | null | undefined, pick: ResultsPick, id: string): DataTable {
  const found = findPick(out, pick);
  const cols = found?.tab.columns ?? [];
  const vals = cols.map((_, j) => resultNumber(found?.row.values?.[j]));
  const lims = cols.map((_, j) => resultRange(found?.ci?.values?.[j]));
  const keep = cols.map((_, j) => j).filter((j) => vals[j] !== null);
  const withCI = keep.length > 0 && keep.every((j) => lims[j]);
  return {
    id,
    name: pick.row,
    kind: 'column',
    replicates: withCI ? 3 : 1,
    xTitle: '',
    x: [null],
    ...(withCI ? { yFormat: 'ul' as const } : {}),
    datasets: keep.map((j) => ({
      id: `${pick.analysisId}~${j}`,
      title: cols[j] || `${j + 1}`,
      values: [withCI ? [vals[j], lims[j]![1], lims[j]![0]] : [vals[j]]],
    })),
  };
}

/** The Y axis title for a results graph: the value, and the interval its error bars show. */
export function resultsYTitle(out: AnalysisOutput | null | undefined, pick: ResultsPick): string {
  const f = findPick(out, pick);
  return f?.ci ? `${pick.row} (with ${f.ciName})` : pick.row;
}

/**
 * Make a graph for each picked results row, in the analysis's table family, and open the
 * first. One undo step. Returns the new graph ids.
 */
export function graphResultRows(analysis: Analysis, out: AnalysisOutput, picks: ResultsPick[]): string[] {
  const s = useStore.getState();
  const graphs: Graph[] = picks.map((pick) => {
    const id = uid('gr');
    const t = resultsTable(out, pick, `${id}~results`);
    const o = defaultGraphOptions(t);
    return {
      id,
      name: `${pick.row}, ${analysis.name}`,
      tableId: analysis.tableId,
      options: { ...o, title: pick.row, xTitle: '', yTitle: resultsYTitle(out, pick), widthMm: Math.max(55, Math.min(120, 30 + 14 * t.datasets.length)), fromResults: pick },
    };
  });
  if (!graphs.length) return [];
  s.update((p) => ({ ...p, graphs: [...p.graphs, ...graphs] }));
  s.select({ kind: 'graph', id: graphs[0].id });
  return graphs.map((g) => g.id);
}
