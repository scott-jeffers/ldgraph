/**
 * Reusing work: run one analysis on other tables of the same kind, and turn a results
 * table into a data table that can be graphed and analyzed. Pure; callers apply the
 * result through store.update so each is one undo step.
 */
import type { ResultTab } from '../analysis/output';
import { newTable } from './factory';
import { uid } from './ids';
import type { Analysis, DataTable, Project } from './types';

/** Tables an analysis could also run on: the same kind of table, other than its own. */
export function similarTables(p: Project, analysisId: string): DataTable[] {
  const a = p.analyses.find((x) => x.id === analysisId);
  const own = p.tables.find((t) => t.id === a?.tableId);
  if (!a || !own) return [];
  return p.tables.filter((t) => t.id !== own.id && t.kind === own.kind && (t.yFormat ?? 'replicates') === (own.yFormat ?? 'replicates'));
}

/**
 * Copies of an analysis on other tables, with the same settings. Data sets are matched by
 * position (the analysis's first, second… data set); when it used every data set of its
 * table, the copy uses every data set of the new one.
 */
export function runOnTables(p: Project, analysisId: string, tableIds: string[]): { project: Project; created: string[] } {
  const a = p.analyses.find((x) => x.id === analysisId);
  const own = p.tables.find((t) => t.id === a?.tableId);
  if (!a || !own) return { project: p, created: [] };
  const usedAll = own.datasets.every((d) => a.datasetIds.includes(d.id));
  const positions = a.datasetIds.map((id) => own.datasets.findIndex((d) => d.id === id)).filter((i) => i >= 0);
  const created: Analysis[] = [];
  for (const id of tableIds) {
    const t = p.tables.find((x) => x.id === id);
    if (!t) continue;
    const datasetIds = usedAll ? t.datasets.map((d) => d.id) : positions.map((i) => t.datasets[i]?.id).filter((x): x is string => !!x);
    if (!datasetIds.length) continue;
    created.push({ ...structuredClone(a), id: uid('an'), tableId: t.id, datasetIds, name: `${a.name} of ${t.name}` });
  }
  return { project: { ...p, analyses: [...p.analyses, ...created] }, created: created.map((c) => c.id) };
}

/** A number written in a results cell, or null for text, ranges and P values like "<0.0001". */
export function resultNumber(s: string | undefined): number | null {
  if (s === undefined) return null;
  const t = s.trim().replace(/^[−–]/, '-').replace(/,(?=\d{3}\b)/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?%?$/i.test(t)) return null;
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
}

/**
 * A Grouped data table from a results table: one row per result row that holds a number,
 * one data set per results column. Section headings and text-only rows are left out.
 */
export function tableFromResults(tab: ResultTab, name: string): DataTable | null {
  const all = tab.rows.filter((r) => !r.section && r.label.trim());
  const rows = all
    .map((r) => ({ label: r.label.trim(), vals: (r.values ?? [r.value]).map(resultNumber) }))
    .filter((r) => r.vals.some((v) => v !== null));
  if (!rows.length) return null;
  // Only as many data sets as there are columns holding numbers.
  const width = Math.max(...rows.map((r) => r.vals.reduce<number>((w, v, j) => (v === null ? w : j + 1), 0)));
  // Blank column headings: take them from a heading row written as text (e.g. "SS, DF, MS").
  const headingRow = tab.rows.find((r) => r.values && r.values.length >= width && r.values.slice(0, width).every((v) => v.trim() && resultNumber(v) === null));
  const titles = Array.from({ length: width }, (_, j) => tab.columns?.[j]?.trim() || headingRow?.values?.[j]?.trim() || (width === 1 ? 'Value' : `Value ${j + 1}`));
  const t = newTable('grouped', name, { datasets: width, replicates: 1, rows: rows.length });
  t.rowTitles = rows.map((r) => r.label);
  t.datasets = titles.map((title, j) => ({ id: uid('ds'), title, values: rows.map((r) => [r.vals[j] ?? null]) }));
  return t;
}
