/**
 * One-click analyses started from a graph: fit a curve to an XY graph, or run the usual test
 * on a column graph and draw its comparison brackets. Each is a normal analysis, added with
 * the same settings the Analyze dialog would use, and linked to the graph in one undo step.
 */
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { uid } from '../model/ids';
import type { Analysis, AnalysisOptions, AnalysisType, DataTable, Graph } from '../model/types';
import { model, type ModelId } from '../stats/nonlinear';
import { msg, t } from '../i18n';

/** The models offered on a graph's menu, most used first. The rest are in the Analyze dialog. */
export const QUICK_MODELS: ModelId[] = ['line', 'decay1', 'decay2', 'assoc1', 'growth', 'inhibitor4', 'agonist4', 'mm', 'poly2'];

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Every X is above zero and they span three or more decades: concentrations, to be fitted on log X. */
export function concentrationX(t: DataTable): boolean {
  const xs = t.x.filter(finite);
  return xs.length > 2 && xs.every((v) => v > 0) && Math.max(...xs) / Math.min(...xs) >= 1000;
}

/** Mean Y of all shown data sets at each X, in X order. */
function profile(t: DataTable): { x: number; y: number }[] {
  const at = new Map<number, number[]>();
  t.x.forEach((x, r) => {
    if (!finite(x)) return;
    for (const d of t.datasets) {
      const v = d.values[r]?.[0];
      if (finite(v)) at.set(x, [...(at.get(x) ?? []), v]);
    }
  });
  return [...at.entries()].sort((a, b) => a[0] - b[0]).map(([x, ys]) => ({ x, y: ys.reduce((s, v) => s + v, 0) / ys.length }));
}

/**
 * A first guess at the model that suits the data, for the "suggested" mark on the menu. It
 * reads the shape only: doses over many decades (or X already in logs, all negative) suggest a
 * dose-response curve, a fall that levels off suggests a decay, a rise that levels off an
 * association, a rise that speeds up growth, and anything else a straight line.
 */
export function suggestModel(t: DataTable): ModelId {
  const p = profile(t);
  if (p.length < 3) return 'line';
  const first = p[0].y;
  const last = p[p.length - 1].y;
  const falling = last < first;
  const logDoses = p.every((q) => q.x < 0) && p[p.length - 1].x - p[0].x >= 2;
  if (concentrationX(t) || logDoses) return falling ? 'inhibitor4' : 'agonist4';
  // Compare the slope over the first part of X with the slope over the rest.
  const mid = (p[0].x + p[p.length - 1].x) / 2;
  const near = p.slice(1, -1).reduce((b, q) => (Math.abs(q.x - mid) < Math.abs(b.x - mid) ? q : b), p[1]);
  const early = Math.abs(near.y - first) / (near.x - p[0].x);
  const late = Math.abs(last - near.y) / (p[p.length - 1].x - near.x);
  if (Math.abs(early - late) / (Math.max(early, late) || 1) < 0.3) return 'line';
  if (falling) return early > late ? 'decay1' : 'line';
  return early > late ? 'assoc1' : 'growth';
}

export function modelName(id: ModelId): string {
  return t(model(id).name);
}

function fitOptions(t: DataTable, id: ModelId): AnalysisOptions {
  return { model: id, logX: concentrationX(t) && !!model(id).logX };
}

/**
 * Fit `id` to the graph's data sets (or just `datasetIds`) and draw the curve. A graph that
 * already draws a nonlinear fit of this table has that fit's model changed instead, so its
 * results sheet and every graph linked to it follow.
 */
export function fitCurve(g: Graph, table: DataTable, id: ModelId, datasetIds?: string[]) {
  const s = useStore.getState();
  const current = s.project.analyses.find((a) => a.id === g.options.fitFrom && a.tableId === table.id);
  if (current && current.type === 'nonlin' && !datasetIds) {
    s.updateAnalysis(current.id, { options: { ...current.options, ...fitOptions(table, id) } });
    useUI.getState().toast(t('Changed the fit to {model}.', { model: modelName(id) }));
    return current.id;
  }
  const a: Analysis = {
    id: uid('an'),
    type: 'nonlin',
    tableId: table.id,
    datasetIds: datasetIds ?? table.datasets.map((d) => d.id),
    options: fitOptions(table, id),
    name: `Nonlinear fit of ${table.name}`,
  };
  s.update((p) => ({
    ...p,
    analyses: [...p.analyses, a],
    graphs: p.graphs.map((x) => (x.id === g.id ? { ...x, options: { ...x.options, fitFrom: a.id } } : x)),
  }));
  useUI.getState().toast(t('Fitted {model}. The results are in “{name}”.', { model: modelName(id), name: a.name }));
  return a.id;
}

export interface QuickTest {
  type: AnalysisType;
  /** The test's name, for the button. */
  name: string;
  /** One line on what it does. */
  why: string;
  options: AnalysisOptions;
}

/**
 * The test bench scientists reach for first on a column table: an unpaired t test for two
 * columns, a one-way ANOVA with Tukey's multiple comparisons for more. Null when the graph
 * can't show brackets.
 */
export function quickTest(t: DataTable): QuickTest | null {
  if (t.kind !== 'column') return null;
  const n = t.datasets.length;
  if (n < 2) return null;
  if (n === 2)
    return { type: 'ttest', name: msg('Unpaired t test'), why: msg('Compares the means of the two columns, two-tailed, assuming equal SDs.'), options: { tKind: 'unpaired' } };
  return { type: 'anova1', name: msg('One-way ANOVA'), why: msg('Then Tukey’s test compares every pair of columns.'), options: {} };
}

/** Run the quick test on the graph's table and draw its brackets, as one undo step. */
export function runQuickTest(g: Graph, table: DataTable): string | null {
  const q = quickTest(table);
  if (!q) return null;
  const a: Analysis = {
    id: uid('an'),
    type: q.type,
    tableId: table.id,
    datasetIds: table.datasets.map((d) => d.id),
    options: q.options,
    name: `${q.name} of ${table.name}`,
  };
  useStore.getState().update((p) => ({
    ...p,
    analyses: [...p.analyses, a],
    graphs: p.graphs.map((x) => (x.id === g.id ? { ...x, options: { ...x.options, comparisonsFrom: a.id } } : x)),
  }));
  useUI.getState().toast(t('Ran {test}. The results are in “{name}”.', { test: t(q.name), name: a.name }));
  return a.id;
}
