/**
 * Find and replace in a data table. Values are compared as the text the grid shows,
 * so "0.5" finds 0.5 however it was typed. Pure; the grid applies a replacement through
 * store.update so it is one undo step.
 */
import type { Cell, DataTable } from './types';
import { parseNumber } from './numbers';

export interface FindHit {
  r: number;
  /** -2 row title, -1 X, otherwise the data set index. */
  col: number;
  rep: number;
}

export interface FindOptions {
  /** Match part of a cell's text, not only the whole cell. */
  part?: boolean;
  /** Leave X values and row titles out. */
  yOnly?: boolean;
}

const text = (v: Cell | string | undefined): string => (v === null || v === undefined ? '' : String(v));
const norm = (s: string) => s.trim().replace(/[−–]/g, '-').toLowerCase();

function matches(cell: string, q: string, part: boolean): boolean {
  if (!cell) return false;
  const a = norm(cell);
  if (part) return a.includes(q);
  if (a === q) return true;
  // Numbers match by value: "1.50" finds 1.5, and "2,5" finds 2.5 where commas are decimals.
  const qn = parseNumber(q);
  return qn !== null && Number.isFinite(qn) && Number(cell) === qn;
}

/** Every cell that matches, row by row, left to right. */
export function findCells(t: DataTable, query: string, o: FindOptions = {}): FindHit[] {
  const q = norm(query);
  if (!q) return [];
  const hits: FindHit[] = [];
  const rows = Math.max(t.x.length, t.rowTitles?.length ?? 0, ...t.datasets.map((d) => d.values.length));
  for (let r = 0; r < rows; r++) {
    if (!o.yOnly) {
      if (t.rowTitles && matches(text(t.rowTitles[r]), q, !!o.part)) hits.push({ r, col: -2, rep: 0 });
      if (t.x.length && matches(text(t.x[r]), q, !!o.part)) hits.push({ r, col: -1, rep: 0 });
    }
    t.datasets.forEach((d, i) => {
      const row = d.values[r] ?? [];
      row.forEach((v, k) => {
        if (matches(text(v), q, !!o.part)) hits.push({ r, col: i, rep: k });
      });
    });
  }
  return hits;
}

/**
 * The table with the hits replaced. In a number cell the result must read as a number
 * (or be blank); cells where it wouldn't are left alone and counted as skipped.
 */
export function replaceCells(t: DataTable, hits: FindHit[], query: string, replacement: string, o: FindOptions = {}): { table: DataTable; replaced: number; skipped: number } {
  const q = query.trim();
  let replaced = 0;
  let skipped = 0;
  const next: DataTable = {
    ...t,
    x: [...t.x],
    rowTitles: t.rowTitles ? [...t.rowTitles] : undefined,
    datasets: t.datasets.map((d) => ({ ...d, values: d.values.map((row) => [...row]) })),
  };
  const newText = (old: string) => (o.part ? old.split(q).join(replacement) : replacement);
  for (const h of hits) {
    if (h.col === -2) {
      next.rowTitles![h.r] = newText(text(next.rowTitles![h.r]));
      replaced++;
      continue;
    }
    const old = h.col === -1 ? next.x[h.r] : next.datasets[h.col].values[h.r]?.[h.rep];
    const n = parseNumber(newText(text(old)));
    if (n !== null && !Number.isFinite(n)) {
      skipped++;
      continue;
    }
    if (h.col === -1) next.x[h.r] = n;
    else next.datasets[h.col].values[h.r][h.rep] = n;
    replaced++;
  }
  return { table: next, replaced, skipped };
}
