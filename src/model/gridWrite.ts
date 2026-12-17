/**
 * Many cell changes as one edit (so one Ctrl+Z undoes a whole fill, move or paste): numbers and
 * formulas, row titles, and labels in text category columns.
 */
import type { Cell, DataTable } from './types';
import { ensureSize, writeCell } from './store';
import { setLabels } from './levels';
import { parseNumber } from './numbers';

export interface CellWrite {
  /** -2 row titles, -1 X, -3 X error, 0+ data sets. */
  col: number;
  rep: number;
  row: number;
  value: Cell | string;
  /** A formula for the cell; null removes one. */
  formula?: string | null;
}

export function applyWrites(t: DataTable, writes: CellWrite[]): DataTable {
  const labels = new Map<number, { row: number; rep: number; text: string }[]>();
  for (const w of writes) {
    if (w.col === -2) {
      t = ensureSize(t, w.row, 0);
      const rowTitles = [...(t.rowTitles ?? [])];
      while (rowTitles.length <= w.row) rowTitles.push('');
      rowTitles[w.row] = w.value == null ? '' : String(w.value);
      t = { ...t, rowTitles };
      continue;
    }
    if (w.col >= 0 && t.datasets[w.col]?.levels) {
      const list = labels.get(w.col) ?? [];
      list.push({ row: w.row, rep: w.rep, text: w.value == null ? '' : String(w.value) });
      labels.set(w.col, list);
      continue;
    }
    let v: Cell;
    if (typeof w.value === 'string') {
      const n = w.value.trim() ? parseNumber(w.value) : null;
      if (w.value.trim() && (n === null || !Number.isFinite(n))) continue;
      v = n;
    } else v = w.value;
    t = writeCell(t, w.col, w.row, w.rep, v, w.formula);
  }
  for (const [col, list] of labels) t = setLabels(t, col, list);
  return t;
}
