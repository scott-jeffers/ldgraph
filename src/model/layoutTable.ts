/**
 * Tables placed on a free-form layout: a results tab or a data table, turned into plain
 * rows of text for drawing. Live, like graphs: they follow the data and the analysis.
 */
import { runCached as runAnalysis } from '../analysis/cache';
import { letter } from './factory';
import { KINDS } from './kinds';
import { formatDate } from './dates';
import type { LayoutItem, Project } from './types';

export interface LayoutTableData {
  title: string;
  columns: string[];
  rows: { cells: string[]; section?: boolean }[];
}

/** A table any layout can show: every results tab and every data table, labelled for a picker. */
export function tableSources(p: Project): { key: string; label: string; patch: Pick<LayoutItem, 'analysisId' | 'tab' | 'tableId'> }[] {
  const out: { key: string; label: string; patch: Pick<LayoutItem, 'analysisId' | 'tab' | 'tableId'> }[] = [];
  for (const a of p.analyses) {
    const t = p.tables.find((x) => x.id === a.tableId);
    if (!t) continue;
    const tabs = runAnalysis(a, t).tabs;
    tabs.forEach((tab, k) => out.push({ key: `a:${a.id}:${k}`, label: tabs.length > 1 ? `${a.name}: ${tab.name}` : a.name, patch: { analysisId: a.id, tab: k, tableId: undefined } }));
  }
  for (const t of p.tables) out.push({ key: `t:${t.id}`, label: `Data: ${t.name}`, patch: { tableId: t.id, analysisId: undefined, tab: undefined } });
  return out;
}

export function tableSourceKey(it: LayoutItem): string {
  return it.analysisId ? `a:${it.analysisId}:${it.tab ?? 0}` : `t:${it.tableId ?? ''}`;
}

const fmt = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '' : String(+v.toPrecision(6)).replace('-', '−'));

/** The rows a table item shows, or null when its results or table were deleted. */
export function layoutTableData(p: Project, it: LayoutItem): LayoutTableData | null {
  if (it.analysisId) {
    const a = p.analyses.find((x) => x.id === it.analysisId);
    const t = a && p.tables.find((x) => x.id === a.tableId);
    if (!a || !t) return null;
    const out = runAnalysis(a, t);
    const tab = out.tabs[Math.min(it.tab ?? 0, out.tabs.length - 1)];
    if (!tab) return { title: a.name, columns: [], rows: out.error ? [{ cells: [out.error] }] : [] };
    // Headings only when the tab names its columns; values come from either form of row.
    const named = tab.columns?.some((c) => c) ? tab.columns! : [];
    return {
      title: out.tabs.length > 1 ? `${a.name}: ${tab.name}` : a.name,
      columns: named,
      rows: tab.rows.map((r) => (r.section ? { cells: [r.label], section: true } : { cells: [r.label, ...(r.values ?? [r.value ?? ''])] })),
    };
  }
  const t = it.tableId ? p.tables.find((x) => x.id === it.tableId) : undefined;
  if (!t) return null;
  const info = KINDS[t.kind];
  const reps = Math.max(1, t.replicates);
  const columns: string[] = [info.hasX ? t.xTitle || 'X' : info.hasRowTitles ? '' : '#'];
  if (t.xErr) columns.push('±');
  t.datasets.forEach((d, i) => {
    const name = d.title || `${info.setWord} ${letter(i)}`;
    for (let r = 0; r < reps; r++) columns.push(reps > 1 ? `${name} ${r + 1}` : name);
  });
  const n = Math.max(info.hasX ? t.x.length : 0, ...t.datasets.map((d) => d.values.length));
  const rows: LayoutTableData['rows'] = [];
  for (let r = 0; r < n; r++) {
    const cells = t.datasets.flatMap((d) => Array.from({ length: reps }, (_, k) => fmt(d.values[r]?.[k])));
    const xv = t.x[r];
    const head = info.hasX ? (t.xDate && xv != null ? formatDate(xv, t.xDate) : fmt(xv)) : info.hasRowTitles ? (t.rowTitles?.[r] ?? '') : String(r + 1);
    const xe = t.xErr ? [fmt(t.xErr[r])] : [];
    if (cells.some((c) => c) || (info.hasX && head)) rows.push({ cells: [head, ...xe, ...cells] });
  }
  return { title: t.name, columns, rows };
}
