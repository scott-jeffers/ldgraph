import { draws } from '../analysis/registry';
import { create } from 'zustand';
import type { Analysis, Cell, DataTable, GraphOptions, Layout, Project, ProjectInfo, SheetRef, TableKind } from './types';
import { emptyDataSet, emptyProject, newGraph, newTable } from './factory';
import { uid } from './ids';
import { getItem, LEGACY_PROJECT_KEY, removeItem, setItem } from '../io/storage';

const HISTORY_LIMIT = 200;

interface State {
  project: Project;
  current: SheetRef;
  past: Project[];
  future: Project[];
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
  loadProject: (p: Project, file?: ProjectFile | null) => void;
  newProject: () => void;
  // Convenience actions
  addTable: (kind: TableKind, name: string, table?: DataTable) => string;
  importTables: (tables: DataTable[]) => void;
  setCell: (tableId: string, col: number, row: number, rep: number, value: Cell) => void;
  setCells: (tableId: string, edits: { col: number; row: number; rep: number; value: Cell }[]) => void;
  renameTable: (tableId: string, name: string) => void;
  renameDataSet: (tableId: string, col: number, title: string) => void;
  setXTitle: (tableId: string, title: string) => void;
  setRowTitles: (tableId: string, edits: { row: number; title: string }[]) => void;
  /** Any structural edit (see model/edit.ts), as one undo step. Analyses drop data sets that no longer exist. */
  editTable: (tableId: string, fn: (t: DataTable) => DataTable) => void;
  addDataSet: (tableId: string) => void;
  removeSheet: (ref: SheetRef) => void;
  addAnalysis: (a: Omit<Analysis, 'id'>) => string;
  updateAnalysis: (id: string, patch: Partial<Analysis>) => void;
  addGraph: (tableId: string, options?: Partial<GraphOptions>) => string;
  updateGraph: (id: string, patch: Partial<GraphOptions>, coalesceKey?: string) => void;
  renameSheet: (ref: SheetRef, name: string) => void;
  setInfo: (patch: Partial<ProjectInfo>) => void;
  addLayout: () => string;
  addFolder: (name?: string, tableIds?: string[]) => string;
  renameFolder: (id: string, name: string) => void;
  /** Removes the folder; its tables stay, outside any folder. */
  removeFolder: (id: string) => void;
  /** Puts a table in a folder (or none), optionally before another table there. */
  moveTable: (tableId: string, folderId: string | null, beforeTableId?: string) => void;
  updateLayout: (id: string, patch: Partial<Layout>, coalesceKey?: string) => void;
}

export interface ProjectFile {
  name: string;
  handle?: FileSystemFileHandle;
}

const PROJECT_KEY = 'project';
const FILE_KEY = 'file';
const SESSION_KEY = 'session';

/** True when the project has changes that are not in its file (or it has no file and holds any work). */
export function hasUnsavedWork(st: Pick<State, 'project' | 'file' | 'fileSaved'> = useStore.getState()): boolean {
  const p = st.project;
  const empty = !p.tables.length && !p.analyses.length && !(p.layouts ?? []).length && !p.info.notes;
  if (st.file) return p !== st.fileSaved;
  return !empty;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/** Write the project to this browser now. Resolves false (and shows the failure) if it couldn't be kept. */
async function writeNow(): Promise<boolean> {
  clearTimeout(saveTimer);
  const st = useStore.getState();
  const fileMeta = st.file ? { name: st.file.name, handle: st.file.handle, dirty: st.project !== st.fileSaved } : null;
  let ok = await setItem(PROJECT_KEY, st.project);
  if (ok) {
    await setItem(FILE_KEY, fileMeta);
    try {
      localStorage.removeItem(LEGACY_PROJECT_KEY);
    } catch {
      /* nothing to tidy */
    }
  } else {
    // No IndexedDB (some private windows): fall back to localStorage, which holds about 5 MB.
    try {
      localStorage.setItem(LEGACY_PROJECT_KEY, JSON.stringify(st.project));
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (useStore.getState().saveState !== (ok ? 'saved' : 'failed')) useStore.setState({ saveState: ok ? 'saved' : 'failed' });
  return ok;
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void writeNow(), 300);
}

// Never lose the last edit when the window closes or goes to the background.
if (typeof window !== 'undefined') {
  const flush = () => void writeNow();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}

/**
 * Bring back the project kept in this browser, before the app first renders.
 * Projects that earlier versions kept in localStorage move to IndexedDB here.
 */
export async function loadSavedProject(): Promise<void> {
  let p = await getItem<Project>(PROJECT_KEY);
  if (!p || p.format !== 'ldgraph-project') {
    p = undefined;
    try {
      const raw = localStorage.getItem(LEGACY_PROJECT_KEY);
      const legacy = raw ? (JSON.parse(raw) as Project) : null;
      if (legacy?.format === 'ldgraph-project') p = legacy;
    } catch {
      /* nothing kept */
    }
  }
  if (!p) return;
  const meta = await getItem<{ name: string; handle?: FileSystemFileHandle; dirty: boolean } | null>(FILE_KEY);
  useStore.setState({
    project: p,
    current: p.tables[0] ? { kind: 'table', id: p.tables[0].id } : { kind: 'info' },
    file: meta ? { name: meta.name, handle: meta.handle } : null,
    fileSaved: meta && !meta.dirty ? p : null,
  });
  void writeNow();
}

/**
 * Save the project now, plus the open sheet and undo history, so an update can
 * reload the app and put everything back. Resolves false if the project couldn't be kept.
 */
export async function keepWorkForReload(): Promise<boolean> {
  if (!(await writeNow())) return false;
  const st = useStore.getState();
  await setItem(SESSION_KEY, { at: Date.now(), current: st.current, past: st.past.slice(-50), future: st.future.slice(0, 50) });
  return true;
}

/** After a reload for an update: bring back the open sheet and undo history. */
export async function restoreSession(): Promise<boolean> {
  const s = await getItem<{ at: number; current: SheetRef; past: Project[]; future: Project[] }>(SESSION_KEY);
  if (!s) return false;
  await removeItem(SESSION_KEY);
  if (Date.now() - s.at > 2 * 60 * 1000) return false;
  useStore.setState({ current: s.current, past: s.past ?? [], future: s.future ?? [] });
  fixSelection(useStore.getState, useStore.setState);
  return true;
}

let lastCoalesce: { key: string; at: number } | null = null;

function mapTable(p: Project, id: string, fn: (t: DataTable) => DataTable): Project {
  return { ...p, tables: p.tables.map((t) => (t.id === id ? fn(t) : t)) };
}

/** Grow a table so that (row, col) exists. */
function ensureSize(t: DataTable, row: number, col: number): DataTable {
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

/** col = -1 addresses the X column. */
function writeCell(t: DataTable, col: number, row: number, rep: number, value: Cell): DataTable {
  t = ensureSize(t, row, Math.max(col, 0));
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

export const useStore = create<State>((set, get) => ({
  project: emptyProject(),
  current: { kind: 'info' },
  past: [],
  future: [],
  saveState: 'saved',
  file: null,
  fileSaved: null,
  setFile(file, saved) {
    set({ file, fileSaved: file ? (saved ?? get().project) : null });
    persist();
  },

  update(fn, coalesceKey) {
    const prev = get().project;
    const next = fn(prev);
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
  loadProject(p, file = null) {
    set({ project: p, past: [], future: [], file, fileSaved: file ? p : null, current: p.tables[0] ? { kind: 'table', id: p.tables[0].id } : { kind: 'info' } });
    persist();
  },
  newProject() {
    const p = emptyProject();
    set({ project: p, past: [], future: [], file: null, fileSaved: null, current: { kind: 'info' } });
    persist();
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
    get().update((p) => mapTable(p, tableId, (t) => edits.reduce((acc, e) => writeCell(acc, e.col, e.row, e.rep, e.value), t)));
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
    get().update((p) => {
      if (ref.kind === 'table') {
        const analyses = p.analyses.filter((a) => a.tableId !== ref.id);
        const graphs = p.graphs.filter((g) => g.tableId !== ref.id);
        return { ...p, tables: p.tables.filter((t) => t.id !== ref.id), analyses, graphs };
      }
      if (ref.kind === 'analysis') {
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
          layouts: p.layouts?.map((l) => ({ ...l, panels: l.panels.map((id) => (id === ref.id ? null : id)) })),
        };
      if (ref.kind === 'layout') return { ...p, layouts: (p.layouts ?? []).filter((l) => l.id !== ref.id) };
      return p;
    });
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
  addLayout() {
    const p = get().project;
    // Start with the graphs that exist, up to four, in a grid that fits them.
    const graphs = p.graphs.slice(0, 4).map((g) => g.id);
    const cols = graphs.length >= 2 ? 2 : 1;
    const rows = graphs.length > 2 ? 2 : 1;
    const l: Layout = {
      id: uid('lay'),
      name: `Figure ${(p.layouts?.length ?? 0) + 1}`,
      widthMm: 175,
      heightMm: rows === 1 ? 75 : 145,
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
}));

function fixSelection(get: () => State, set: (s: Partial<State>) => void) {
  const { current, project } = get();
  const exists =
    current.kind === 'info' ||
    current.kind === 'layouts' ||
    (current.kind === 'table' && project.tables.some((t) => t.id === current.id)) ||
    (current.kind === 'analysis' && project.analyses.some((a) => a.id === current.id)) ||
    (current.kind === 'graph' && project.graphs.some((g) => g.id === current.id)) ||
    (current.kind === 'layout' && (project.layouts ?? []).some((l) => l.id === current.id));
  if (!exists) set({ current: project.tables[0] ? { kind: 'table', id: project.tables[0].id } : { kind: 'info' } });
}

/** The table a sheet belongs to (its "family"). */
export function familyTableId(p: Project, ref: SheetRef): string | null {
  if (ref.kind === 'table') return ref.id;
  if (ref.kind === 'analysis') return p.analyses.find((a) => a.id === ref.id)?.tableId ?? null;
  if (ref.kind === 'graph') return p.graphs.find((g) => g.id === ref.id)?.tableId ?? null;
  return null;
}
