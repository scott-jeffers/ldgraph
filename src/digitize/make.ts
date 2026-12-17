/**
 * The read points as an ordinary table and graph: XY for points or curves, Column when only
 * the heights matter (bars, dot plots).
 */
import type { DataTable, Graph, Project } from '../model/types';
import { defaultGraphOptions, newTable } from '../model/factory';
import { uid } from '../model/ids';
import type { Read } from './calibrate';

export type MakeAs = 'xy' | 'column';

export function digitizedTable(name: string, sets: string[], pts: Read[], as: MakeAs): DataTable {
  if (as === 'column') {
    const cols = sets.map((_, i) => pts.filter((p) => p.set === i).map((p) => p.y));
    const t = newTable('column', name, { datasets: sets.length, rows: Math.max(1, ...cols.map((c) => c.length)) });
    sets.forEach((s, i) => {
      t.datasets[i].title = s;
      cols[i].forEach((v, r) => (t.datasets[i].values[r][0] = v));
    });
    return t;
  }
  // XY: one row per point, sorted by X within each set, its Y in its own set's column.
  const rows = [...pts].sort((a, b) => a.set - b.set || a.x - b.x);
  const t = newTable('xy', name, { datasets: sets.length, rows: Math.max(1, rows.length) });
  sets.forEach((s, i) => (t.datasets[i].title = s));
  rows.forEach((p, r) => {
    t.x[r] = p.x;
    t.datasets[p.set].values[r][0] = p.y;
  });
  return t;
}

export function addDigitized(p: Project, t: DataTable, opts: { connect: boolean; xLog: boolean; yLog: boolean }): { project: Project; graphId: string } {
  const g: Graph = {
    id: uid('gr'),
    name: t.name,
    tableId: t.id,
    options: {
      ...defaultGraphOptions(t),
      ...(t.kind === 'xy' ? { style: opts.connect ? 'points-line' : 'points', xLog: opts.xLog || undefined } : {}),
      yLog: opts.yLog || undefined,
    },
  };
  return { project: { ...p, tables: [...p.tables, t], graphs: [...p.graphs, g] }, graphId: g.id };
}
