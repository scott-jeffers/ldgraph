import { draws } from '../analysis/registry';
import { create } from 'zustand';
import type { Analysis, Cell, DataTable, GraphOptions, Layout, Project, ProjectInfo, Report, SheetRef, TableKind } from './types';
import { emptyDataSet, emptyProject, newGraph, newTable } from './factory';
import { uid } from './ids';
import { t } from '../i18n';
import { useUI } from './ui';
import { schedulePersist as persist, type ProjectFile } from '../io/library';
import { formulaAt, formulaKey, recalcProject, setFormula } from './formula';

const HISTORY_LIMIT = 200;

export interface State {
  /** The library entry being worked on; null shows the welcome screen. */
  projectId: string | null;
  project: Project;
  current: SheetRef;
  past: Project[];
  future: Project[];
  /** A project opened from a share link: shown, never saved here, and not editable until saved as a copy. */
  viewOnly: boolean;
  /** Whether the last save in this browser worked. 'failed' means the work exists only in this tab. */
  saveState: 'saved' | 'failed';
  /** The file this project was opened from or last saved to. A handle is present where the browser can write back to it. */
  file: ProjectFile | null;
  /** The project as it was when last written to that file; compared by identity to tell whether there are unsaved changes. */
  fileSaved: Project | null;
  /** Record that the project was just written to (or opened from) a file. */
  setFile: (file: ProjectFile | null, saved?: Project) => void;
  /** Mutations: each records one undo step. */
  update: (fn: (p: Project) => Project, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (ref: SheetRef) => void;
  /** Show a project (see io/library.ts, which keeps the library). Clears undo. */
  loadProject: (id: string, p: Project, file?: ProjectFile | null, fileSaved?: Project | null, viewOnly?: boolean) => void;
  /** Back to the welcome screen. */
  unloadProject: () => void;
  // Convenience actions
  addTable: (kind: TableKind, name: string, table?: DataTable) => string;
  importTables: (tables: DataTable[]) => void;
  setCell: (tableId: string, col: number, row: number, rep: number, value: Cell) => void;
  setCells: (tableId: string, edits: { col: number; row: number; rep: number; value: Cell; formula?: string | null }[]) => void;
  renameTable: (tableId: string, name: string) => void;
  renameDataSet: (tableId: string, col: number, title: string) => void;
  setXTitle: (tableId: string, title: string) => void;
  /** Dates or plain numbers as X values, with any X cells to write in the same undo step. */
  setXDate: (tableId: string, kind: 'date' | 'datetime' | undefined, edits?: { row: number; value: Cell }[]) => void;
  setRowTitles: (tableId: string, edits: { row: number; title: string }[]) => void;
  /** Any structural edit (see model/edit.ts), as one undo step. Analyses drop data sets that no longer exist. */
  editTable: (tableId: string, fn: (t: DataTable) => DataTable) => void;
  addDataSet: (tableId: string) => void;
  removeSheet: (ref: SheetRef) => void;
  /** Delete several sheets as one undo step. */
  removeSheets: (refs: SheetRef[]) => void;
  addAnalysis: (a: Omit<Analysis, 'id'>) => string;
  updateAnalysis: (id: string, patch: Partial<Analysis>) => void;
  addGraph: (tableId: string, options?: Partial<GraphOptions>) => string;
  updateGraph: (id: string, patch: Partial<GraphOptions>, coalesceKey?: string) => void;
  renameSheet: (ref: SheetRef, name: string) => void;
  setInfo: (patch: Partial<ProjectInfo>) => void;
  /** A new layout with these graphs (default: the first four), in a grid that fits them. */
  addLayout: (graphIds?: string[]) => string;
  addFolder: (name?: string, tableIds?: string[]) => string;
  renameFolder: (id: string, name: string) => void;
  /** Removes the folder; its tables stay, outside any folder. */
  removeFolder: (id: string) => void;
  /** Puts a table in a folder (or none), optionally before another table there. */
  moveTable: (tableId: string, folderId: string | null, beforeTableId?: string) => void;
  updateLayout: (id: string, patch: Partial<Layout>, coalesceKey?: string) => void;
  addReport: (report: Report) => void;
  updateReport: (id: string, patch: Partial<Report>, coalesceKey?: string) => void;
}

export type { ProjectFile } from '../io/library';
export { hasUnsavedWork, keepWorkForReload, restoreSession } from '../io/library';

/** Edits to a shared project are refused with a short note, at most every few seconds. */
let lastNotice = 0;
function viewOnlyNotice(): void {
  if (Date.now() - lastNotice < 4000) return;
  lastNotice = Date.now();
  useUI.getState().toast(t('This shared project is view only. Choose Save a copy to edit it.'));
}

let lastCoalesce: { key: string; at: number } | null = null;

function mapTable(p: Project, id: string, fn: (t: DataTable) => DataTable): Project {
  return { ...p, tables: p.tables.map((t) => (t.id === id ? fn(t) : t)) };
}

/** Grow a table so that (row, col) exists. */
export function ensureSize(t: DataTable, row: number, col: number): DataTable {
  let datasets = t.datasets;
  if (col >= datasets.length) {
    const rows = Math.max(t.x.length, ...datasets.map((d) => d.values.length));
    datasets = [...datasets];
    for (let i = datasets.length; i <= col; i++) datasets.push(emptyDataSet(i, rows, t.replicates));
  }
  const need = row + 1;
  const x = t.x.length < need ? [...t.x, ...Array.from({ length: need - t.x.length }, () => null)] : t.x;
  datasets = datasets.map((d) =>
    d.values.length < need
      ? { ...d, values: [...d.values, ...Array.from({ length: need - d.values.length }, () => Array.from({ length: t.replicates }, () => null as Cell))] }
      : d,
  );
  const out = { ...t, x, datasets };
  if (t.rowTitles && t.rowTitles.length < need) out.rowTitles = [...t.rowTitles, ...Array.from({ length: need - t.rowTitles.length }, () => '')];
  return out;
}

/** col = -1 addresses the X column, -3 its X error column. */
export function writeCell(t: DataTable, col: number, row: number, rep: number, value: Cell, formula?: string | null): DataTable {
  t = ensureSize(t, row, Math.max(col, 0));
  // Typing a value over a formula replaces it; a formula keeps its cell's last value until recalculated.
  if (formula !== undefined || formulaAt(t, col, row, rep)) t = setFormula(t, col, row, rep, formula ?? null);
  if (col === -3) {
    const xErr = [...(t.xErr ?? [])];
    while (xErr.length < row) xErr.push(null);
    xErr[row] = value;
    return { ...t, xErr };
  }
  if (col < 0) {
    const x = [...t.x];
    x[row] = value;
    return { ...t, x };
  }
  const datasets = t.datasets.map((d, i) => {
    if (i !== col) return d;
    const values = d.values.map((r, ri) => (ri === row ? r.map((v, k) => (k === rep ? value : v)) : r));
    return { ...d, values };
  });
  return { ...t, datasets };
}

/**
 * Many writeCell calls at once. The table's arrays are copied once, not once per cell,
 * so filling a formula down a long column stays quick.
 */
export function writeCells(t: DataTable, edits: { col: number; row: number; rep: number; value: Cell; formula?: string | null }[]): DataTable {
  if (edits.length < 4) return edits.reduce((acc, e) => writeCell(acc, e.col, e.row, e.rep, e.value, e.formula), t);
  let maxRow = 0;
  let maxCol = 0;
  for (const e of edits) {
    maxRow = Math.max(maxRow, e.row);
    maxCol = Math.max(maxCol, e.col);
  }
  t = ensureSize(t, maxRow, maxCol);
  let formulas: Record<string, string> | undefined;
  const x = [...t.x];
  let xErr: Cell[] | undefined;
  const values = new Map<number, Cell[][]>();
  const copied = new Set<string>();
  for (const e of edits) {
    const key = formulaKey(t, e.col, e.row, e.rep);
    if (key && (e.formula !== undefined || (formulas ?? t.formulas)?.[key])) {
      formulas ??= { ...(t.formulas ?? {}) };
      if (e.formula) formulas[key] = e.formula.trim().startsWith('=') ? e.formula.trim() : `=${e.formula.trim()}`;
      else delete formulas[key];
    }
    if (e.col === -3) {
      xErr ??= [...(t.xErr ?? [])];
      while (xErr.length < e.row) xErr.push(null);
      xErr[e.row] = e.value;
    } else if (e.col < 0) x[e.row] = e.value;
    else {
      let v = values.get(e.col);
      if (!v) values.set(e.col, (v = [...t.datasets[e.col].values]));
      const rk = `${e.col}:${e.row}`;
      if (!copied.has(rk)) {
        v[e.row] = [...v[e.row]];
        copied.add(rk);
      }
      v[e.row][e.rep] = e.value;
    }
  }
  const out: DataTable = { ...t, x, datasets: values.size ? t.datasets.map((d, i) => (values.has(i) ? { ...d, values: values.get(i)! } : d)) : t.datasets };
  if (xErr) out.xErr = xErr;
  if (formulas) out.formulas = Object.keys(formulas).length ? formulas : undefined;
  return out;
}

function withoutSheet(p: Project, ref: SheetRef): Project {
  if (ref.kind === 'table') {
    const analyses = p.analyses.filter((a) => a.tableId !== ref.id);
    const graphs = p.graphs.filter((g) => g.tableId !== ref.id);
    return { ...p, tables: p.tables.filter((t) => t.id !== ref.id), analyses, graphs };
  }
  if (ref.kind === 'analysis') {
    // Graphs of this analysis's results go with it.
    const own = p.graphs.filter((g) => g.options.fromResults?.analysisId === ref.id);
    if (own.length) p = own.reduce<Project>((q, g) => withoutSheet(q, { kind: 'graph', id: g.id }), p);
    return {
      ...p,
      analyses: p.analyses.filter((a) => a.id !== ref.id),
      graphs: p.graphs.map((g) =>
        g.options.comparisonsFrom === ref.id || g.options.fitFrom === ref.id
          ? {
              ...g,
              options: {
                ...g.options,
                comparisonsFrom: g.options.comparisonsFrom === ref.id ? null : g.options.comparisonsFrom,
                fitFrom: g.options.fitFrom === ref.id ? null : g.options.fitFrom,
              },
            }
          : g,
      ),
    };
  }
  if (ref.kind === 'graph')
    return {
      ...p,
      graphs: p.graphs.filter((g) => g.id !== ref.id),
      layouts: p.layouts?.map((l) => ({ ...l, panels: l.panels.map((id) => (id === ref.id ? null : id)), items: l.items?.filter((it) => it.graphId !== ref.id) })),
    };
  if (ref.kind === 'layout') return { ...p, layouts: (p.layouts ?? []).filter((l) => l.id !== ref.id) };
  if (ref.kind === 'report') return { ...p, reports: (p.reports ?? []).filter((r) => r.id !== ref.id) };
  return p;
}

export const useStore = create<State>((set, get) => ({
  projectId: null,
  project: emptyProject(),
  current: { kind: 'info' },
  past: [],
  future: [],
  viewOnly: false,
  saveState: 'saved',
  file: null,
  fileSaved: null,
  setFile(file, saved) {
    set({ file, fileSaved: file ? (saved ?? get().project) : null });
    persist();
  },

  update(fn, coalesceKey) {
    if (get().viewOnly) return viewOnlyNotice();
    const prev = get().project;
    // Formulas in tables follow every change.
    const next = recalcProject(fn(prev));
    if (next === prev) return;
    const now = Date.now();
    const coalesce = coalesceKey && lastCoalesce && lastCoalesce.key === coalesceKey && now - lastCoalesce.at < 800;
    lastCoalesce = coalesceKey ? { key: coalesceKey, at: now } : null;
    set((s) => ({
      project: next,
      past: coalesce ? s.past : [...s.past.slice(-HISTORY_LIMIT + 1), prev],
      future: [],
    }));
    persist();
  },
  undo() {
    const { past, project, future } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future] });
    fixSelection(get, set);
    persist();
  },
  redo() {
    const { past, project, future } = get();
    if (!future.length) return;
    const next = future[0];
    set({ project: next, past: [...past, project], future: future.slice(1) });
    fixSelection(get, set);
    persist();
  },
  select(ref) {
    set({ current: ref });
  },
  loadProject(id, p, file = null, fileSaved, viewOnly = false) {
    set({
      projectId: id,
      viewOnly,
      project: p,
      past: [],
      future: [],
      file,
      fileSaved: fileSaved === undefined ? (file ? p : null) : fileSaved,
      saveState: 'saved',
      current: p.tables[0] ? { kind: 'table', id: p.tables[0].id } : { kind: 'info' },
    });
    persist();
  },
  unloadProject() {
    set({ projectId: null, viewOnly: false, project: emptyProject(), past: [], future: [], file: null, fileSaved: null, saveState: 'saved', current: { kind: 'info' } });
  },

  addTable(kind, name, table) {
    const t = table ?? newTable(kind, name);
    const g = newGraph(t);
    get().update((p) => ({ ...p, tables: [...p.tables, t], graphs: [...p.graphs, g] }));
    set({ current: { kind: 'table', id: t.id } });
    return t.id;
  },
  importTables(tables) {
    if (!tables.length) return;
    const graphs = tables.map((t) => newGraph(t));
    get().update((p) => ({ ...p, tables: [...p.tables, ...tables], graphs: [...p.graphs, ...graphs] }));
    set({ current: { kind: 'table', id: tables[0].id } });
  },
  setCell(tableId, col, row, rep, value) {
    get().update((p) => mapTable(p, tableId, (t) => writeCell(t, col, row, rep, value)));
  },
  setCells(tableId, edits) {
    get().update((p) => mapTable(p, tableId, (t) => writeCells(t, edits)));
  },
  renameTable(tableId, name) {
    get().update((p) => mapTable(p, tableId, (t) => ({ ...t, name })), `rename-${tableId}`);
  },
  renameDataSet(tableId, col, title) {
    get().update(
      (p) => mapTable(p, tableId, (t) => ({ ...t, datasets: t.datasets.map((d, i) => (i === col ? { ...d, title } : d)) })),
      `ds-title-${tableId}-${col}`,
    );
  },
  setXDate(tableId, kind, edits = []) {
    get().update((p) =>
      mapTable(p, tableId, (t) => edits.reduce<DataTable>((acc, e) => writeCell(acc, -1, e.row, 0, e.value), { ...t, xDate: kind })),
    );
  },
  setXTitle(tableId, title) {
    get().update((p) => mapTable(p, tableId, (t) => ({ ...t, xTitle: title })), `x-title-${tableId}`);
  },
  setRowTitles(tableId, edits) {
    get().update((p) =>
      mapTable(p, tableId, (t) =>
        edits.reduce((acc, e) => {
          const g = ensureSize(acc, e.row, 0);
          const rowTitles = [...(g.rowTitles ?? [])];
          while (rowTitles.length <= e.row) rowTitles.push('');
          rowTitles[e.row] = e.title;
          return { ...g, rowTitles };
        }, t),
      ),
    );
  },
  editTable(tableId, fn) {
    get().update((p) => {
      const before = p.tables.find((t) => t.id === tableId);
      if (!before) return p;
      const after = fn(before);
      if (after === before) return p;
      const ids = new Set(after.datasets.map((d) => d.id));
      const lost = before.datasets.some((d) => !ids.has(d.id));
      return {
        ...p,
        tables: p.tables.map((t) => (t.id === tableId ? after : t)),
        analyses: lost
          ? p.analyses.map((a) => (a.tableId === tableId ? { ...a, datasetIds: a.datasetIds.filter((id) => ids.has(id)) } : a))
          : p.analyses,
      };
    });
  },
  addDataSet(tableId) {
    get().update((p) =>
      mapTable(p, tableId, (t) => ensureSize(t, Math.max(0, t.x.length - 1, ...t.datasets.map((d) => d.values.length - 1)), t.datasets.length)),
    );
  },
  removeSheet(ref) {
    get().update((p) => withoutSheet(p, ref));
    fixSelection(get, set);
  },
  removeSheets(refs) {
    get().update((p) => refs.reduce(withoutSheet, p));
    fixSelection(get, set);
  },
  addAnalysis(a) {
    const id = uid('an');
    get().update((p) => {
      // Link the new analysis to the table's first graph, the way users expect results to show up on it.
      const graphs = p.graphs.map((g) => {
        if (g.tableId !== a.tableId) return g;
        if (draws(a.type) === 'comparisons' && !g.options.comparisonsFrom) return { ...g, options: { ...g.options, comparisonsFrom: id } };
        if (draws(a.type) === 'curve' && !g.options.fitFrom) return { ...g, options: { ...g.options, fitFrom: id } };
        return g;
      });
      return { ...p, analyses: [...p.analyses, { ...a, id }], graphs };
    });
    set({ current: { kind: 'analysis', id } });
    return id;
  },
  updateAnalysis(id, patch) {
    get().update((p) => ({ ...p, analyses: p.analyses.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  },
  addGraph(tableId, options) {
    const t = get().project.tables.find((x) => x.id === tableId);
    if (!t) return '';
    const g = newGraph(t);
    if (options) g.options = { ...g.options, ...options };
    const n = get().project.graphs.filter((x) => x.tableId === tableId).length;
    if (n) g.name = `${t.name} (${n + 1})`;
    get().update((p) => ({ ...p, graphs: [...p.graphs, g] }));
    set({ current: { kind: 'graph', id: g.id } });
    return g.id;
  },
  updateGraph(id, patch, coalesceKey) {
    get().update(
      (p) => ({ ...p, graphs: p.graphs.map((g) => (g.id === id ? { ...g, options: { ...g.options, ...patch } } : g)) }),
      coalesceKey,
    );
  },
  renameSheet(ref, name) {
    if (ref.kind === 'table') return get().renameTable(ref.id, name);
    get().update(
      (p) =>
        ref.kind === 'analysis'
          ? { ...p, analyses: p.analyses.map((a) => (a.id === ref.id ? { ...a, name } : a)) }
          : ref.kind === 'graph'
            ? { ...p, graphs: p.graphs.map((g) => (g.id === ref.id ? { ...g, name } : g)) }
            : ref.kind === 'layout'
              ? { ...p, layouts: (p.layouts ?? []).map((l) => (l.id === ref.id ? { ...l, name } : l)) }
              : ref.kind === 'report'
                ? { ...p, reports: (p.reports ?? []).map((r) => (r.id === ref.id ? { ...r, name } : r)) }
                : p,
      `rename-${'id' in ref ? ref.id : ref.kind}`,
    );
  },
  setInfo(patch) {
    get().update((p) => ({ ...p, info: { ...p.info, ...patch } }), `info-${Object.keys(patch).join()}`);
  },
  addFolder(name, tableIds = []) {
    const id = uid('fld');
    const n = (get().project.folders ?? []).length;
    get().update((p) => ({
      ...p,
      folders: [
        ...(p.folders ?? []).map((f) => ({ ...f, tableIds: f.tableIds.filter((t) => !tableIds.includes(t)) })),
        { id, name: name ?? `Folder ${n + 1}`, tableIds },
      ],
    }));
    return id;
  },
  renameFolder(id, name) {
    get().update((p) => ({ ...p, folders: (p.folders ?? []).map((f) => (f.id === id ? { ...f, name } : f)) }));
  },
  removeFolder(id) {
    get().update((p) => ({ ...p, folders: (p.folders ?? []).filter((f) => f.id !== id) }));
  },
  moveTable(tableId, folderId, beforeTableId) {
    get().update((p) => {
      const folders = (p.folders ?? []).map((f) => ({ ...f, tableIds: f.tableIds.filter((t) => t !== tableId) }));
      let tables = p.tables;
      if (beforeTableId && beforeTableId !== tableId) {
        // Reorder the table list too, so the order holds in every view.
        const t = tables.find((x) => x.id === tableId)!;
        tables = tables.filter((x) => x.id !== tableId);
        const at = tables.findIndex((x) => x.id === beforeTableId);
        tables = at < 0 ? [...tables, t] : [...tables.slice(0, at), t, ...tables.slice(at)];
      }
      if (folderId) {
        const f = folders.find((x) => x.id === folderId);
        if (f) {
          const at = beforeTableId ? f.tableIds.indexOf(beforeTableId) : -1;
          f.tableIds = at < 0 ? [...f.tableIds, tableId] : [...f.tableIds.slice(0, at), tableId, ...f.tableIds.slice(at)];
        }
      }
      return { ...p, tables, folders };
    });
  },
  addLayout(graphIds) {
    const p = get().project;
    // Start with the graphs that exist, up to four, in a grid that fits them.
    const graphs = graphIds?.length ? graphIds.slice(0, 12) : p.graphs.slice(0, 4).map((g) => g.id);
    const cols = graphs.length >= 5 ? 3 : graphs.length >= 2 ? 2 : 1;
    const rows = Math.max(1, Math.ceil(graphs.length / cols));
    const l: Layout = {
      id: uid('lay'),
      name: `Figure ${(p.layouts?.length ?? 0) + 1}`,
      widthMm: 175,
      heightMm: Math.min(240, rows === 1 ? 75 : 70 * rows + 5),
      rows,
      cols,
      panels: Array.from({ length: rows * cols }, (_, i) => graphs[i] ?? null),
      letters: 'upper',
      gapMm: 4,
    };
    get().update((q) => ({ ...q, layouts: [...(q.layouts ?? []), l] }));
    set({ current: { kind: 'layout', id: l.id } });
    return l.id;
  },
  updateLayout(id, patch, key) {
    get().update((p) => ({ ...p, layouts: (p.layouts ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)) }), key);
  },
  addReport(report) {
    get().update((q) => ({ ...q, reports: [...(q.reports ?? []), report] }));
    set({ current: { kind: 'report', id: report.id } });
  },
  updateReport(id, patch, key) {
    get().update((p) => ({ ...p, reports: (p.reports ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)) }), key);
  },
}));

export function fixSelection(get: () => State, set: (s: Partial<State>) => void) {
  const { current, project } = get();
  const exists =
    current.kind === 'info' ||
    current.kind === 'layouts' ||
    (current.kind === 'table' && project.tables.some((t) => t.id === current.id)) ||
    (current.kind === 'analysis' && project.analyses.some((a) => a.id === current.id)) ||
    (current.kind === 'graph' && project.graphs.some((g) => g.id === current.id)) ||
    (current.kind === 'layout' && (project.layouts ?? []).some((l) => l.id === current.id)) ||
    (current.kind === 'report' && (project.reports ?? []).some((r) => r.id === current.id));
  if (!exists) set({ current: project.tables[0] ? { kind: 'table', id: project.tables[0].id } : { kind: 'info' } });
}

/** The table a sheet belongs to (its "family"). */
export function familyTableId(p: Project, ref: SheetRef): string | null {
  if (ref.kind === 'table') return ref.id;
  if (ref.kind === 'analysis') return p.analyses.find((a) => a.id === ref.id)?.tableId ?? null;
  if (ref.kind === 'graph') return p.graphs.find((g) => g.id === ref.id)?.tableId ?? null;
  return null;
}
