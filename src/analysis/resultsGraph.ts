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
import { t as tr } from '../i18n';

/** A range written in a results cell: "9253 to 10731". */
export function resultRange(s: string | undefined): [number, number] | null {
  const m = s?.split(/\s+to\s+/);
  if (!m || m.length !== 2) return null;
  const a = resultNumber(m[0]);
  const b = resultNumber(m[1]);
  return a === null || b === null ? null : [Math.min(a, b), Math.max(a, b)];
}

/** The number a results cell starts with: "12.5", or the value of "−10.28 ± 1.383". */
export function leadNumber(s: string | undefined): number | null {
  return resultNumber(s) ?? resultNumber(s?.split(/\s*±\s*/)[0]);
}

/** Results laid out as one list (label, value) rather than in columns, like a t test's. */
const isList = (tab: ResultTab) => !tab.columns?.length;

/** Each row's section heading, by row index. */
function sections(tab: ResultTab): string[] {
  let cur = '';
  return tab.rows.map((r) => (r.section ? (cur = r.label) : cur));
}

/** Rows that can be graphed: not headings, with a plain number in at least one column. */
export function graphableRow(tab: ResultTab, row: KVRow): boolean {
  if (row.section) return false;
  if (isList(tab)) return leadNumber(row.value) !== null && !/confidence interval|^\d+(\.\d+)?% CI/i.test(row.label);
  return !!row.values?.some((v) => resultNumber(v) !== null);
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
  if (isList(tab)) {
    // A list: the confidence interval is the next row of the same section named for one.
    for (let k = at + 1; k < tab.rows.length && !tab.rows[k].section; k++) {
      const r = tab.rows[k];
      const lvl = /^(\d+(\.\d+)?)% (confidence interval|CI)/i.exec(r.label);
      if (lvl && resultRange(r.value)) return { tab, row: tab.rows[at], ci: r, ciName: `${lvl[1]}% CI` };
      if (graphableRow(tab, r)) break;
    }
    return { tab, row: tab.rows[at] };
  }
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
  if (found && isList(found.tab)) {
    const v = leadNumber(found.row.value);
    const lim = resultRange(found.ci?.value);
    return {
      id,
      name: pick.row,
      kind: 'column',
      replicates: lim ? 3 : 1,
      xTitle: '',
      x: [null],
      ...(lim ? { yFormat: 'ul' as const } : {}),
      datasets: v === null ? [] : [{ id: `${pick.analysisId}~0`, title: withNames(listTitle(pick.row), found.tab), values: [lim ? [v, lim[1], lim[0]] : [v]] }],
    };
  }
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

/** A data set title from a list row's label: what is in its brackets ("B − A"), else the label without "± SEM". */
export function listTitle(label: string): string {
  const inner = /\(([^()]+)\)/.exec(label)?.[1];
  return inner && !/^\d/.test(inner) ? inner : label.replace(/\s*±\s*\w+$/, '');
}

/** "B − A" with the compared columns' names, from the results' "Column A" and "Column B" rows. */
function withNames(label: string, tab: ResultTab): string {
  const name = (k: 'A' | 'B') => tab.rows.find((r) => !r.section && r.label === `Column ${k}`)?.value;
  const a = name('A');
  const b = name('B');
  return a && b ? label.replace(/\bB\s*[−-]\s*A\b/, `${b} − ${a}`).replace(/\bA\s*[−-]\s*B\b/, `${a} − ${b}`) : label;
}

/** Rows that read as a difference or effect, which an estimation plot shows against zero. */
export const DIFFERENCE = /^(difference|mean of differences|mean difference|median difference|difference between)/i;

/** The Y axis title for a results graph: the value, and the interval its error bars show. */
export function resultsYTitle(out: AnalysisOutput | null | undefined, pick: ResultsPick): string {
  const f = findPick(out, pick);
  if (f && isList(f.tab) && DIFFERENCE.test(pick.row)) return f.ci ? `Difference (${f.ciName})` : 'Difference';
  const name = f && isList(f.tab) ? pick.row.replace(/\s*±\s*\w+$/, '') : pick.row;
  return f?.ci ? `${name} (with ${f.ciName})` : name;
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
    const diff = DIFFERENCE.test(pick.row);
    return {
      id,
      name: `${pick.row}, ${analysis.name}`,
      tableId: analysis.tableId,
      options: {
        ...o,
        title: pick.row.replace(/\s*±\s*\w+$/, ''),
        xTitle: '',
        yTitle: resultsYTitle(out, pick),
        widthMm: Math.max(diff ? 70 : 55, Math.min(120, 30 + 14 * t.datasets.length)),
        fromResults: pick,
        // A difference reads against no difference: a point with its interval, and a dashed line
        // at zero, which the axis includes (an estimation plot).
        // Drawn as a forest plot: the difference as a point, its CI as a line, and a dashed line at
        // zero (no difference). Switched to a column style, a dashed zero line stays.
        ...(diff
          ? {
              style: 'forest' as const,
              showPoints: false,
              errorBar: 'ci95' as const,
              refLine: 0,
              zeroLine: true,
              yFromZero: true,
              widthMm: 90,
              heightMm: 22 + 10 * t.datasets.length,
              xTitle: resultsYTitle(out, pick),
              yTitle: '',
              title: pick.row.replace(/\s*±\s*\w+$/, '').replace(/\s*\([^()]*\)$/, ''),
            }
          : {}),
      },
    };
  });
  if (!graphs.length) return [];
  s.update((p) => ({ ...p, graphs: [...p.graphs, ...graphs] }));
  s.select({ kind: 'graph', id: graphs[0].id });
  return graphs.map((g) => g.id);
}

/** A graph suggestion for a results sheet, best first. */
export interface ResultsSuggestion {
  label: string;
  why?: string;
  run: () => void;
}

/**
 * Graphs that suit an analysis's results: a difference with its CI (an estimation plot), every
 * best-fit value, and the data graph with the test's brackets or the fitted curve.
 */
export function resultsSuggestions(analysis: Analysis, out: AnalysisOutput | null | undefined, tabIndex: number, drawsWhat: 'comparisons' | 'curve' | undefined): ResultsSuggestion[] {
  const tab = out?.tabs[tabIndex];
  const res: ResultsSuggestion[] = [];
  if (tab && out) {
    const rows = tab.rows.map((r, i) => ({ r, i })).filter(({ r }) => graphableRow(tab, r));
    const diff = rows.find(({ r }) => DIFFERENCE.test(r.label));
    if (diff) {
      const pick = pickFor(analysis.id, tab, diff.i);
      const f = findPick(out, pick);
      res.push({ label: f?.ci ? tr('Difference with its {ci}', { ci: f.ciName ?? '95% CI' }) : tr('The difference'), why: tr('An estimation plot: the difference as a point, its interval as a bar, and a dashed line at zero.'), run: () => void graphResultRows(analysis, out, [pick]) });
    }
    const fits = rows.filter(({ i }) => /^Best-fit values/.test(pickFor(analysis.id, tab, i).section));
    if (fits.length > 1) res.push({ label: tr('Every best-fit value'), why: tr('One graph per parameter, each data set with its 95% CI.'), run: () => void graphResultRows(analysis, out, fits.map(({ i }) => pickFor(analysis.id, tab, i))) });
  }
  const s = useStore.getState();
  const existing = s.project.graphs.find((g) => g.tableId === analysis.tableId && !g.options.fromResults && !g.options.view);
  if (drawsWhat === 'comparisons')
    res.push({
      label: tr('The data, with this P value as a bracket'),
      why: existing ? tr('Adds the bracket to {name}.', { name: existing.name }) : tr('Makes a graph of the data with the bracket.'),
      run: () => {
        if (existing) {
          s.updateGraph(existing.id, { comparisonsFrom: analysis.id });
          s.select({ kind: 'graph', id: existing.id });
        } else s.addGraph(analysis.tableId, { comparisonsFrom: analysis.id });
      },
    });
  if (drawsWhat === 'curve')
    res.push({
      label: tr('The data, with the fitted curve'),
      why: existing ? tr('Draws the curve on {name}.', { name: existing.name }) : tr('Makes a graph of the data with the curve.'),
      run: () => {
        if (existing) {
          s.updateGraph(existing.id, { fitFrom: analysis.id });
          s.select({ kind: 'graph', id: existing.id });
        } else s.addGraph(analysis.tableId, { fitFrom: analysis.id });
      },
    });
  if (!drawsWhat)
    res.push({
      label: existing ? tr('Open the graph of the data') : tr('A graph of the data'),
      run: () => (existing ? s.select({ kind: 'graph', id: existing.id }) : void s.addGraph(analysis.tableId)),
    });
  return res;
}
