/**
 * Category columns: text labels stored as 1-based codes with a list of levels, so the
 * numeric table model, share links and older versions all keep working.
 */
import type { Cell, DataSet, DataTable } from './types';

export const isCategory = (ds?: DataSet): boolean => !!ds?.levels;

/** The label of a code, or undefined for an empty cell. */
export function levelLabel(ds: DataSet, v: Cell | undefined): string | undefined {
  if (v === null || v === undefined) return undefined;
  return ds.levels?.[v - 1] ?? String(v);
}

/** The code for a label, adding the label as a new level when it is new. Matching ignores case. */
export function codeFor(levels: string[], text: string): { code: number | null; levels: string[] } {
  const s = text.trim();
  if (!s) return { code: null, levels };
  const i = levels.findIndex((l) => l.toLowerCase() === s.toLowerCase());
  if (i >= 0) return { code: i + 1, levels };
  return { code: levels.length + 1, levels: [...levels, s] };
}

/** Write labels into a category column, as (row, replicate, text) edits. */
export function setLabels(t: DataTable, col: number, edits: { row: number; rep: number; text: string }[]): DataTable {
  const ds = t.datasets[col];
  if (!ds) return t;
  let levels = ds.levels ?? [];
  const values = ds.values.map((r) => [...r]);
  for (const e of edits) {
    const r = codeFor(levels, e.text);
    levels = r.levels;
    while (values.length <= e.row) values.push(Array(t.replicates).fill(null));
    values[e.row][e.rep] = r.code;
  }
  const formulas = t.formulas && Object.fromEntries(Object.entries(t.formulas).filter(([k]) => !edits.some((e) => k === `${ds.id}:${e.row}:${e.rep}`)));
  return { ...t, formulas, datasets: t.datasets.map((d, i) => (i === col ? { ...d, levels, values } : d)) };
}

/** Turn a number column into a category column: each distinct number becomes a label. */
export function toCategories(t: DataTable, col: number): DataTable {
  const ds = t.datasets[col];
  if (!ds || ds.levels) return t;
  const distinct = [...new Set(ds.values.flat().filter((v): v is number => v !== null))].sort((a, b) => a - b);
  const levels = distinct.map((v) => String(v));
  const values = ds.values.map((r) => r.map((v) => (v === null ? null : distinct.indexOf(v) + 1)));
  return { ...t, datasets: t.datasets.map((d, i) => (i === col ? { ...d, levels, values } : d)) };
}

/** Turn a category column back into numbers: labels that read as numbers keep their value, others empty. */
export function toNumbers(t: DataTable, col: number): DataTable {
  const ds = t.datasets[col];
  if (!ds?.levels) return t;
  const values = ds.values.map((r) =>
    r.map((v) => {
      if (v === null) return null;
      const n = Number(ds.levels![v - 1]?.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }),
  );
  const { levels: _l, ...rest } = ds;
  void _l;
  return { ...t, datasets: t.datasets.map((d, i) => (i === col ? { ...rest, values } : d)) };
}
