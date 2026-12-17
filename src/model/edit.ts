/**
 * Pure edits on a data table: rows, data sets, sorting, filling and excluded
 * values. Each returns a new table and keeps X, row titles, values and
 * exclusions lined up. The store wraps these so each is one undo step.
 */
import type { Cell, DataSet, DataTable } from './types';
import { emptyDataSet, usedRows } from './factory';
import { remapFormulaRows } from './formula';

function rowCount(t: DataTable) {
  return Math.max(t.x.length, t.rowTitles?.length ?? 0, ...t.datasets.map((d) => d.values.length));
}

function blankRow(reps: number): Cell[] {
  return Array.from({ length: reps }, () => null);
}

function spliceRows<T>(arr: T[] | undefined, at: number, count: number, make: () => T): T[] | undefined {
  if (!arr) return arr;
  const out = [...arr];
  while (out.length < at) out.push(make());
  out.splice(at, 0, ...Array.from({ length: count }, make));
  return out;
}

/** Insert `count` blank rows before row `at`. */
export function insertRows(t: DataTable, at: number, count = 1): DataTable {
  if (count <= 0 || at > rowCount(t) + 1000) return t;
  return remapFormulaRows({
    ...t,
    x: spliceRows(t.x, at, count, () => null)!,
    xErr: t.xErr && spliceRows(t.xErr, at, count, () => null),
    rowTitles: spliceRows(t.rowTitles, at, count, () => ''),
    datasets: t.datasets.map((d) => ({
      ...d,
      values: spliceRows(d.values, at, count, () => blankRow(t.replicates))!,
      excluded: d.excluded && spliceRows(d.excluded, at, count, () => []),
    })),
  }, (r) => (r >= at ? r + count : r));
}

/** Delete the given rows; the rows below move up. */
export function deleteRows(t: DataTable, rows: number[]): DataTable {
  const gone = new Set(rows);
  if (!gone.size) return t;
  const keep = <T>(arr: T[] | undefined) => arr && arr.filter((_, i) => !gone.has(i));
  const below = [...gone].sort((a, b) => a - b);
  return remapFormulaRows({
    ...t,
    x: keep(t.x)!,
    xErr: keep(t.xErr),
    rowTitles: keep(t.rowTitles),
    datasets: t.datasets.map((d) => ({ ...d, values: keep(d.values)!, excluded: keep(d.excluded) })),
  }, (r) => (gone.has(r) ? -1 : r - below.filter((g) => g < r).length));
}

/** Insert a blank data set before index `at` (or at the end). */
export function insertDataSet(t: DataTable, at = t.datasets.length): DataTable {
  const ds = emptyDataSet(t.datasets.length, rowCount(t), t.replicates);
  // Name it after its position among the data sets, skipping names in use.
  const used = new Set(t.datasets.map((d) => d.title));
  let k = t.datasets.length;
  while (used.has(ds.title)) ds.title = emptyDataSet(++k, 0, 1).title;
  const datasets = [...t.datasets];
  datasets.splice(Math.max(0, Math.min(at, datasets.length)), 0, ds);
  return { ...t, datasets };
}

/** Delete data sets by index. A table always keeps at least one. */
export function deleteDataSets(t: DataTable, idx: number[]): DataTable {
  const gone = new Set(idx);
  const datasets = t.datasets.filter((_, i) => !gone.has(i));
  if (!datasets.length || datasets.length === t.datasets.length) return t;
  return { ...t, datasets };
}

/** Move data set `from` to position `to`. */
export function moveDataSet(t: DataTable, from: number, to: number): DataTable {
  if (from === to || to < 0 || to >= t.datasets.length || from < 0 || from >= t.datasets.length) return t;
  const datasets = [...t.datasets];
  const [d] = datasets.splice(from, 1);
  datasets.splice(to, 0, d);
  return { ...t, datasets };
}

/** col = -2 row titles, -1 X, -3 X error, else a data set; rep is the subcolumn. */
export interface ColKey {
  col: number;
  rep: number;
}

function cellOf(t: DataTable, r: number, k: ColKey): Cell | string {
  if (k.col === -2) return t.rowTitles?.[r] ?? '';
  if (k.col === -1) return t.x[r] ?? null;
  if (k.col === -3) return t.xErr?.[r] ?? null;
  return t.datasets[k.col]?.values[r]?.[k.rep] ?? null;
}

/**
 * Sort the used rows by one column, keeping each row together. Blank keys go
 * last either way; ties keep their order.
 */
export function sortRows(t: DataTable, key: ColKey, dir: 1 | -1): DataTable {
  const n = usedRows(t);
  const order = Array.from({ length: n }, (_, i) => i);
  const blank = (v: Cell | string) => v === null || v === '';
  order.sort((a, b) => {
    const va = cellOf(t, a, key);
    const vb = cellOf(t, b, key);
    if (blank(va) || blank(vb)) return blank(va) === blank(vb) ? a - b : blank(va) ? 1 : -1;
    const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), undefined, { numeric: true });
    return c === 0 ? a - b : c * dir;
  });
  const pick = <T>(arr: T[] | undefined, fill: () => T) => arr && [...order.map((i) => arr[i] ?? fill()), ...arr.slice(n)];
  const where = new Map(order.map((from, to) => [from, to]));
  return remapFormulaRows({
    ...t,
    x: pick(t.x, () => null)!,
    xErr: pick(t.xErr, () => null),
    rowTitles: pick(t.rowTitles, () => ''),
    datasets: t.datasets.map((d) => ({
      ...d,
      values: pick(d.values, () => blankRow(t.replicates))!,
      excluded: d.excluded && pick(d.excluded, () => []),
    })),
  }, (r) => where.get(r) ?? r);
}

/**
 * Values for a fill series down `length` cells, continuing from the first one
 * or two numbers: `add` repeats their difference (1, 2, 3…), `multiply` repeats
 * their ratio (0.1, 1, 10…). With one number, add steps by 1 and multiply by 10.
 */
export function series(first: number, second: number | null, length: number, kind: 'add' | 'multiply'): number[] {
  const out: number[] = [];
  if (kind === 'add') {
    const step = second === null ? 1 : second - first;
    for (let i = 0; i < length; i++) out.push(clean(first + i * step));
  } else {
    const f = second === null || first === 0 ? 10 : second / first;
    for (let i = 0; i < length; i++) out.push(clean(first * f ** i));
  }
  return out;
}

/** Trim floating-point noise (0.30000000000000004 → 0.3). */
function clean(v: number) {
  return Number.isFinite(v) ? Number(v.toPrecision(12)) : v;
}

/** Mark cells excluded or included. Cells are [data set, row, rep]. */
export function setExcluded(t: DataTable, cells: [number, number, number][], on: boolean): DataTable {
  const by = new Map<number, [number, number][]>();
  for (const [c, r, k] of cells) {
    if (c < 0 || c >= t.datasets.length) continue;
    by.set(c, [...(by.get(c) ?? []), [r, k]]);
  }
  if (!by.size) return t;
  return {
    ...t,
    datasets: t.datasets.map((d, i) => {
      const list = by.get(i);
      if (!list) return d;
      const ex = (d.excluded ?? []).map((row) => [...(row ?? [])]);
      for (const [r, k] of list) {
        while (ex.length <= r) ex.push([]);
        ex[r][k] = on;
      }
      const any = ex.some((row) => row.some(Boolean));
      const out: DataSet = { ...d, excluded: any ? ex : undefined };
      if (!any) delete out.excluded;
      return out;
    }),
  };
}

export function isExcluded(d: DataSet, r: number, k: number): boolean {
  return !!d.excluded?.[r]?.[k];
}

/** How many entered values are excluded. */
export function excludedCount(t: DataTable): number {
  let n = 0;
  for (const d of t.datasets)
    d.excluded?.forEach((row, r) =>
      row?.forEach((on, k) => {
        if (on && d.values[r]?.[k] !== null && d.values[r]?.[k] !== undefined) n++;
      }),
    );
  return n;
}

/**
 * The table as analyses and graphs see it: excluded values become blanks. In a
 * table entered as summary data (mean, SD, n…), excluding any part of a row's
 * entry leaves out that whole entry.
 */
export function withoutExcluded(t: DataTable): DataTable {
  if (!t.datasets.some((d) => d.excluded?.some((row) => row?.some(Boolean)))) return t;
  const summary = !!t.yFormat && t.yFormat !== 'replicates';
  return {
    ...t,
    datasets: t.datasets.map((d) => {
      if (!d.excluded) return d;
      const values = d.values.map((row, r) => {
        const ex = d.excluded?.[r];
        if (!ex?.some(Boolean)) return row;
        return summary ? row.map(() => null) : row.map((v, k) => (ex[k] ? null : v));
      });
      const { excluded: _drop, ...rest } = d;
      void _drop;
      return { ...rest, values };
    }),
  };
}

/** Change the number of side-by-side replicates; extra subcolumns are dropped. */
export function setReplicates(t: DataTable, reps: number): DataTable {
  if (reps < 1 || reps === t.replicates) return t;
  const fit = <T>(row: T[] | undefined, fill: T) => {
    const r = (row ?? []).slice(0, reps);
    while (r.length < reps) r.push(fill);
    return r;
  };
  return {
    ...t,
    replicates: reps,
    datasets: t.datasets.map((d) => ({
      ...d,
      values: d.values.map((row) => fit(row, null as Cell)),
      excluded: d.excluded?.map((row) => (row ?? []).slice(0, reps)),
    })),
  };
}

/** True if dropping to `reps` subcolumns would throw away entered values. */
export function replicatesLoseData(t: DataTable, reps: number): boolean {
  return t.datasets.some((d) => d.values.some((row) => row.slice(reps).some((v) => v !== null)));
}
