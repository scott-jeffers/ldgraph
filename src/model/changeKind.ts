/**
 * Change table type: replaces a table with the same data as another table type (see
 * convert.ts), and brings its graphs and analyses along. One project in, one project out,
 * so the store records it as a single undo step.
 *
 * - Graphs keep their type when the new table fits it (directly or after a step), and
 *   otherwise take the new table's first type. A graph that was already drawn through a
 *   step to this very type becomes a plain graph of it.
 * - Analyses that the new table type can run stay as they are and run again on the new
 *   data. The rest are kept but paused: their results say what they need, and they work
 *   again if the table changes back.
 */
import type { Analysis, DataTable, Graph, Project, TableKind } from './types';
import { convertTable, type ConvertOptions } from './convert';
import { duplicateSheet } from './sheetOps';
import { KINDS } from './kinds';
import { ANALYSES } from '../analysis/registry';
import { currentType, typeStates } from '../graph/graphTypes';
import { t as tr } from '../i18n';

/** Whether an analysis can run on a table of this type. */
export function analysisFits(a: Pick<Analysis, 'type'>, kind: TableKind): boolean {
  return ANALYSES.some((d) => d.type === a.type && d.tables.includes(kind));
}

export interface LinkedChange {
  kind: 'graph' | 'analysis';
  id: string;
  name: string;
  /** kept: unchanged type; redrawn: now another type; paused: an analysis that can't run on the new type. */
  status: 'kept' | 'redrawn' | 'paused';
  /** For a redrawn graph, the new type's name (English, translate on show). */
  to?: string;
  /** For a graph: it now reads the new table through a step. */
  step?: boolean;
}

/** The graph options after the change, and what happened to the graph. */
function graphAfter(g: Graph, before: DataTable, after: DataTable, analyses: Analysis[]): { graph: Graph; change: LinkedChange } {
  const o = g.options;
  const cur = currentType(before, o);
  const states = typeStates(after);
  const same = states.find((s) => s.id === cur && s.state !== 'no');
  const pick = same ?? states.find((s) => s.state === 'fit') ?? states[0];
  // Brackets and fit lines stay when their analysis still runs and the graph reads the table directly.
  const still = (id: string | null) => (id && pick.state === 'fit' && analyses.some((a) => a.id === id && analysisFits(a, after.kind)) ? id : null);
  const patch = { ...(pick.patch ?? {}), comparisonsFrom: still(o.comparisonsFrom), fitFrom: still(o.fitFrom) };
  if (after.kind !== 'xy') patch.xLog = false;
  const graph: Graph = { ...g, options: { ...o, ...patch } };
  return {
    graph,
    change: { kind: 'graph', id: g.id, name: g.name, status: same ? 'kept' : 'redrawn', step: pick.state === 'step', ...(same ? {} : { to: pick.name }) },
  };
}

/** What happens to each graph and analysis of the table, for the dialog's list. */
export function linkedChanges(p: Project, tableId: string, to: TableKind, opts: ConvertOptions = {}): LinkedChange[] {
  const before = p.tables.find((t) => t.id === tableId);
  if (!before) return [];
  const after = convertTable(before, to, opts).table;
  return [
    ...p.analyses
      .filter((a) => a.tableId === tableId)
      .map((a): LinkedChange => ({ kind: 'analysis', id: a.id, name: a.name, status: analysisFits(a, to) ? 'kept' : 'paused' })),
    ...p.graphs.filter((g) => g.tableId === tableId).map((g) => graphAfter(g, before, after, p.analyses).change),
  ];
}

/** The project with the table changed to another type. Returns the project unchanged if the table is missing. */
export function changeTableKind(p: Project, tableId: string, to: TableKind, opts: ConvertOptions = {}, keepCopy = false): Project {
  const before = p.tables.find((t) => t.id === tableId);
  if (!before || before.kind === to) return p;
  let q = p;
  if (keepCopy) {
    const dup = duplicateSheet(p, { kind: 'table', id: tableId });
    if (dup && dup.copy.kind === 'table') {
      const copyId = dup.copy.id;
      const name = tr('{name} (as {kind})', { name: before.name, kind: tr(KINDS[before.kind].name) });
      q = { ...dup.project, tables: dup.project.tables.map((t) => (t.id === copyId ? { ...t, name } : t)) };
    }
  }
  const after = convertTable(before, to, opts).table;
  return {
    ...q,
    tables: q.tables.map((t) => (t.id === tableId ? after : t)),
    graphs: q.graphs.map((g) => (g.tableId === tableId ? graphAfter(g, before, after, q.analyses).graph : g)),
  };
}
