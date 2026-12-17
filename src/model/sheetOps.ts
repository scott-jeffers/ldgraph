/**
 * Whole-sheet operations: duplicate a sheet, duplicate a table with everything
 * linked to it, and move a sheet up or down. Pure; callers run them through
 * store.update so each is one undo step.
 */
import type { Analysis, DataTable, Graph, Layout, Project, Report, SheetRef } from './types';
import { uid } from './ids';

function copyName(name: string, taken: string[]): string {
  const base = name.replace(/ \(copy(?: \d+)?\)$/, '');
  let n = `${base} (copy)`;
  for (let k = 2; taken.includes(n); k++) n = `${base} (copy ${k})`;
  return n;
}

function insertAfter<T extends { id: string }>(arr: T[], afterId: string, items: T[]): T[] {
  const i = arr.findIndex((x) => x.id === afterId);
  return i < 0 ? [...arr, ...items] : [...arr.slice(0, i + 1), ...items, ...arr.slice(i + 1)];
}

function copyTable(t: DataTable, name: string): { table: DataTable; dsMap: Map<string, string> } {
  const dsMap = new Map<string, string>();
  const table: DataTable = structuredClone(t);
  table.id = uid('tbl');
  table.name = name;
  table.datasets = table.datasets.map((d) => {
    const id = uid('ds');
    dsMap.set(d.id, id);
    return { ...d, id };
  });
  return { table, dsMap };
}

/** Keep a copied table in the same folder as its original. */
function sameFolder(p: Project, originalId: string, copyId: string): Project['folders'] {
  return p.folders?.map((f) => {
    const i = f.tableIds.indexOf(originalId);
    return i < 0 ? f : { ...f, tableIds: [...f.tableIds.slice(0, i + 1), copyId, ...f.tableIds.slice(i + 1)] };
  });
}

/**
 * Duplicate one sheet, placed right after it. A data table is copied alone;
 * copied results and graphs stay linked to the same table; a layout keeps its panels.
 */
export function duplicateSheet(p: Project, ref: SheetRef): { project: Project; copy: SheetRef } | null {
  if (ref.kind === 'table') {
    const t = p.tables.find((x) => x.id === ref.id);
    if (!t) return null;
    const { table } = copyTable(t, copyName(t.name, p.tables.map((x) => x.name)));
    return { project: { ...p, tables: insertAfter(p.tables, t.id, [table]), folders: sameFolder(p, t.id, table.id) }, copy: { kind: 'table', id: table.id } };
  }
  if (ref.kind === 'analysis') {
    const a = p.analyses.find((x) => x.id === ref.id);
    if (!a) return null;
    const c: Analysis = { ...structuredClone(a), id: uid('an'), name: copyName(a.name, p.analyses.map((x) => x.name)) };
    return { project: { ...p, analyses: insertAfter(p.analyses, a.id, [c]) }, copy: { kind: 'analysis', id: c.id } };
  }
  if (ref.kind === 'graph') {
    const g = p.graphs.find((x) => x.id === ref.id);
    if (!g) return null;
    const c: Graph = { ...structuredClone(g), id: uid('gr'), name: copyName(g.name, p.graphs.map((x) => x.name)) };
    return { project: { ...p, graphs: insertAfter(p.graphs, g.id, [c]) }, copy: { kind: 'graph', id: c.id } };
  }
  if (ref.kind === 'layout') {
    const l = (p.layouts ?? []).find((x) => x.id === ref.id);
    if (!l) return null;
    const c: Layout = { ...structuredClone(l), id: uid('lay'), name: copyName(l.name, (p.layouts ?? []).map((x) => x.name)) };
    return { project: { ...p, layouts: insertAfter(p.layouts ?? [], l.id, [c]) }, copy: { kind: 'layout', id: c.id } };
  }
  if (ref.kind === 'report') {
    const r = (p.reports ?? []).find((x) => x.id === ref.id);
    if (!r) return null;
    const c: Report = { ...structuredClone(r), id: uid('rep'), name: copyName(r.name, (p.reports ?? []).map((x) => x.name)), blocks: r.blocks.map((b) => ({ ...b, id: uid('rb') })) };
    return { project: { ...p, reports: insertAfter(p.reports ?? [], r.id, [c]) }, copy: { kind: 'report', id: c.id } };
  }
  return null;
}

/**
 * Duplicate a data table with its results and graphs, all linked to the copy,
 * for running the same analysis on the next experiment. `keepData` false gives
 * an empty table with the same columns.
 */
export function duplicateFamily(p: Project, tableId: string, keepData = true): { project: Project; copy: SheetRef } | null {
  const t = p.tables.find((x) => x.id === tableId);
  if (!t) return null;
  const { table, dsMap } = copyTable(t, copyName(t.name, p.tables.map((x) => x.name)));
  if (!keepData) {
    table.x = table.x.map(() => null);
    table.datasets = table.datasets.map((d) => {
      const { excluded: _e, ...rest } = d;
      void _e;
      return { ...rest, values: d.values.map((row) => row.map(() => null)) };
    });
    if (table.credit) delete table.credit;
  }
  const anMap = new Map<string, string>();
  const analyses: Analysis[] = p.analyses
    .filter((a) => a.tableId === tableId)
    .map((a) => {
      const id = uid('an');
      anMap.set(a.id, id);
      return {
        ...structuredClone(a),
        id,
        tableId: table.id,
        name: a.name.includes(t.name) ? a.name.replace(t.name, table.name) : `${a.name} (copy)`,
        datasetIds: a.datasetIds.map((d) => dsMap.get(d) ?? d),
      };
    });
  const graphs: Graph[] = p.graphs
    .filter((g) => g.tableId === tableId)
    .map((g) => {
      const c = structuredClone(g);
      c.id = uid('gr');
      c.tableId = table.id;
      c.name = g.name.includes(t.name) ? g.name.replace(t.name, table.name) : `${g.name} (copy)`;
      if (c.options.title === t.name) c.options.title = table.name;
      c.options.comparisonsFrom = g.options.comparisonsFrom ? (anMap.get(g.options.comparisonsFrom) ?? null) : null;
      c.options.fitFrom = g.options.fitFrom ? (anMap.get(g.options.fitFrom) ?? null) : null;
      return c;
    });
  const lastAn = [...p.analyses].reverse().find((a) => a.tableId === tableId);
  const lastGr = [...p.graphs].reverse().find((g) => g.tableId === tableId);
  return {
    project: {
      ...p,
      tables: insertAfter(p.tables, t.id, [table]),
      analyses: lastAn ? insertAfter(p.analyses, lastAn.id, analyses) : [...p.analyses, ...analyses],
      graphs: lastGr ? insertAfter(p.graphs, lastGr.id, graphs) : [...p.graphs, ...graphs],
      folders: sameFolder(p, t.id, table.id),
    },
    copy: { kind: 'table', id: table.id },
  };
}

/**
 * Move a sheet one place up (-1) or down (+1) among the sheets listed with it:
 * tables in their folder (or outside any), results and graphs among those of
 * the same table, layouts among layouts. Returns p unchanged at an end.
 */
export function moveSheet(p: Project, ref: SheetRef, dir: -1 | 1): Project {
  const swap = <T extends { id: string }>(arr: T[], peers: (x: T) => boolean): T[] => {
    const i = arr.findIndex((x) => 'id' in ref && x.id === ref.id);
    if (i < 0) return arr;
    let j = i + dir;
    while (j >= 0 && j < arr.length && !peers(arr[j])) j += dir;
    if (j < 0 || j >= arr.length) return arr;
    const out = [...arr];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  };
  if (ref.kind === 'table') {
    const folder = p.folders?.find((f) => f.tableIds.includes(ref.id));
    if (folder) {
      const ids = [...folder.tableIds];
      const i = ids.indexOf(ref.id);
      const j = i + dir;
      if (j < 0 || j >= ids.length) return p;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      const tables = swap(p.tables, (x) => x.id === ids[i]);
      return { ...p, tables, folders: p.folders!.map((f) => (f.id === folder.id ? { ...f, tableIds: ids } : f)) };
    }
    const inFolder = new Set((p.folders ?? []).flatMap((f) => f.tableIds));
    const tables = swap(p.tables, (x) => !inFolder.has(x.id));
    return tables === p.tables ? p : { ...p, tables };
  }
  if (ref.kind === 'analysis') {
    const a = p.analyses.find((x) => x.id === ref.id);
    const analyses = swap(p.analyses, (x) => x.tableId === a?.tableId);
    return analyses === p.analyses ? p : { ...p, analyses };
  }
  if (ref.kind === 'graph') {
    const g = p.graphs.find((x) => x.id === ref.id);
    const graphs = swap(p.graphs, (x) => x.tableId === g?.tableId);
    return graphs === p.graphs ? p : { ...p, graphs };
  }
  if (ref.kind === 'layout') {
    const layouts = swap(p.layouts ?? [], () => true);
    return layouts === p.layouts ? p : { ...p, layouts };
  }
  if (ref.kind === 'report') {
    const reports = swap(p.reports ?? [], () => true);
    return reports === p.reports ? p : { ...p, reports };
  }
  return p;
}

/**
 * Drop results or graphs at a new place among those of the same table (the sheet
 * tabs' drag): `ids` land just before `beforeId`, or after the last of their kind
 * when it is null. With `copy`, copies land there and the originals stay put.
 * Returns the project and the sheets now at the drop place.
 */
export function placeSheets(
  p: Project,
  kind: 'analysis' | 'graph',
  ids: string[],
  beforeId: string | null,
  copy = false,
): { project: Project; placed: SheetRef[] } {
  const place = <T extends { id: string; name: string; tableId: string }>(arr: T[], prefix: string): { arr: T[]; placed: string[] } => {
    const moving = arr.filter((x) => ids.includes(x.id));
    if (!moving.length) return { arr, placed: [] };
    const tableId = moving[0].tableId;
    const taken = arr.map((x) => x.name);
    const items = copy
      ? moving.map((x) => {
          const c = { ...structuredClone(x), id: uid(prefix), name: copyName(x.name, taken) };
          taken.push(c.name);
          return c;
        })
      : moving;
    const rest = copy ? arr : arr.filter((x) => !ids.includes(x.id));
    let at = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
    if (at < 0) {
      const lastPeer = rest.reduce((k, x, i) => (x.tableId === tableId ? i : k), -1);
      at = lastPeer < 0 ? rest.length : lastPeer + 1;
    }
    const out = [...rest.slice(0, at), ...items, ...rest.slice(at)];
    const same = !copy && out.every((x, i) => x === arr[i]);
    return { arr: same ? arr : out, placed: items.map((x) => x.id) };
  };
  if (kind === 'analysis') {
    const r = place(p.analyses, 'an');
    return { project: r.arr === p.analyses ? p : { ...p, analyses: r.arr }, placed: r.placed.map((id) => ({ kind, id })) };
  }
  const r = place(p.graphs, 'gr');
  return { project: r.arr === p.graphs ? p : { ...p, graphs: r.arr }, placed: r.placed.map((id) => ({ kind, id })) };
}
