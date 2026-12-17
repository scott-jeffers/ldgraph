/**
 * The graph builder's model: a table seen as records with named fields, the drop zones the
 * person fills, and the view those make (scatter, categories or histogram, in panels).
 * Pure functions, so the preview and "Make this a graph" read the same thing.
 */
import type { DataTable, PaletteName } from '../model/types';
import { usedRows } from '../model/factory';
import { isExcluded } from '../model/edit';
import { msg } from '../i18n';

export type FieldKind = 'number' | 'category';

export interface Field {
  key: string;
  name: string;
  kind: FieldKind;
  /** One value per record: a number, a category label, or null when empty. */
  values: (number | string | null)[];
}

export type Zone = 'x' | 'y' | 'color' | 'panels' | 'size';
export const ZONES: Zone[] = ['x', 'y', 'color', 'panels', 'size'];
export const ZONE_LABEL: Record<Zone, string> = { x: msg('X'), y: msg('Y'), color: msg('Color'), panels: msg('Panels'), size: msg('Size') };

export type Mark = 'points' | 'line' | 'box' | 'bars' | 'hist';
export const MARKS: { id: Mark; label: string }[] = [
  { id: 'points', label: msg('Points') },
  { id: 'line', label: msg('Line') },
  { id: 'box', label: msg('Box') },
  { id: 'bars', label: msg('Bars') },
  { id: 'hist', label: msg('Histogram') },
];

export interface Spec {
  x?: string;
  y?: string;
  color?: string;
  panels?: string;
  size?: string;
  mark: Mark;
  smoother: 'none' | 'linear';
  /** Panels share their axis ranges. */
  shared: boolean;
  palette: PaletteName;
  pointSize: number;
}

export const DEFAULT_SPEC: Spec = { mark: 'points', smoother: 'none', shared: true, palette: 'stain', pointSize: 3.5 };

/** The tables the builder can read, as records. */
export const builderTakes = (t: DataTable) => ['multi', 'column', 'grouped', 'xy'].includes(t.kind) && !t.yFormat;

/** A table as records with fields. Excluded values count as empty. */
export function fieldsOf(t: DataTable): Field[] {
  const rows = usedRows(t);
  const val = (c: number, r: number, k: number) => {
    const d = t.datasets[c];
    const v = d.values[r]?.[k] ?? null;
    return v === null || isExcluded(d, r, k) ? null : v;
  };
  if (t.kind === 'multi') {
    return t.datasets.map((d, c) => ({
      key: d.id,
      name: d.title || `Column ${c + 1}`,
      kind: d.levels ? 'category' : 'number',
      values: Array.from({ length: rows }, (_, r) => {
        const v = val(c, r, 0);
        return v === null ? null : d.levels ? (d.levels[v - 1] ?? String(v)) : v;
      }),
    }));
  }
  // Wide tables become long: one record per value, with where it sat as categories.
  const group: (string | null)[] = [];
  const row: (string | null)[] = [];
  const xs: (number | null)[] = [];
  const ys: (number | null)[] = [];
  t.datasets.forEach((d, c) => {
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < t.replicates; k++) {
        const v = val(c, r, k);
        if (v === null) continue;
        group.push(d.title || `Data set ${c + 1}`);
        row.push(t.rowTitles?.[r] || `Row ${r + 1}`);
        xs.push(t.x[r] ?? null);
        ys.push(v);
      }
  });
  if (t.kind === 'xy')
    return [
      { key: 'x', name: t.xTitle || 'X', kind: 'number', values: xs },
      { key: 'y', name: 'Y', kind: 'number', values: ys },
      { key: 'set', name: 'Data set', kind: 'category', values: group },
    ];
  if (t.kind === 'grouped')
    return [
      { key: 'row', name: 'Row', kind: 'category', values: row },
      { key: 'set', name: 'Column', kind: 'category', values: group },
      { key: 'value', name: 'Value', kind: 'number', values: ys },
    ];
  return [
    { key: 'set', name: 'Group', kind: 'category', values: group },
    { key: 'value', name: 'Value', kind: 'number', values: ys },
  ];
}

/** Category labels in their natural order: numbers by value, text as first seen. */
export function levelsOf(f: Field): string[] {
  const seen: string[] = [];
  for (const v of f.values) if (v !== null && !seen.includes(String(v))) seen.push(String(v));
  return seen.every((s) => Number.isFinite(Number(s))) ? seen.sort((a, b) => Number(a) - Number(b)) : seen;
}

export interface ViewPoint {
  /** A number on a numeric X axis, or the category label. */
  x: number | string;
  y: number;
  /** Index into colorLevels, or 0 with no color. */
  c: number;
  size?: number;
}

export interface Panel {
  title: string | null;
  points: ViewPoint[];
}

export interface View {
  kind: 'empty' | 'scatter' | 'categories' | 'hist';
  /** What to do next, when the zones don't make a graph yet. */
  prompt?: string;
  panels: Panel[];
  colorLevels: string[];
  xLevels: string[];
  xName: string;
  yName: string;
  /** Histogram: the numeric field being counted. */
  histOf?: string;
}

const byKey = (fields: Field[], k?: string) => (k ? fields.find((f) => f.key === k) : undefined);

/** What the filled zones make. */
export function buildView(fields: Field[], spec: Spec): View {
  const fx = byKey(fields, spec.x);
  const fy = byKey(fields, spec.y);
  const fc = byKey(fields, spec.color);
  const fp = byKey(fields, spec.panels);
  const fs = byKey(fields, spec.size);
  const colorLevels = fc ? levelsOf(fc) : [];
  const panelLevels = fp ? levelsOf(fp) : [null];
  const empty = (prompt: string): View => ({ kind: 'empty', prompt, panels: [], colorLevels, xLevels: [], xName: '', yName: '' });
  const n = fields[0]?.values.length ?? 0;

  if (spec.mark === 'hist') {
    const f = fy?.kind === 'number' ? fy : fx?.kind === 'number' ? fx : undefined;
    if (!f) return empty(msg('A histogram counts a number column. Drop one on X or Y.'));
    const panels = panelLevels.map((pl) => ({
      title: pl,
      points: Array.from({ length: n }, (_, i) => i)
        .filter((i) => f.values[i] !== null && (pl === null || String(fp!.values[i]) === pl))
        .map((i) => ({ x: 0, y: f.values[i] as number, c: fc ? Math.max(0, colorLevels.indexOf(String(fc.values[i]))) : 0 })),
    }));
    return { kind: 'hist', panels, colorLevels, xLevels: [], xName: f.name, yName: 'Count', histOf: f.key };
  }
  if (!fy) return empty(msg('Drop a column on Y to start.'));
  if (fy.kind !== 'number') return empty(msg('Y needs a number column. Put text categories on X, Color or Panels.'));
  // Box and bars want groups on X; a number column there is read as groups (years, doses).
  const xAsCategory = !fx || fx.kind === 'category' || spec.mark === 'box' || spec.mark === 'bars';
  const xLevels = fx && xAsCategory ? levelsOf(fx) : [];
  const panels: Panel[] = panelLevels.map((pl) => {
    const points: ViewPoint[] = [];
    for (let i = 0; i < n; i++) {
      const y = fy.values[i];
      if (typeof y !== 'number') continue;
      if (pl !== null && String(fp!.values[i]) !== pl) continue;
      let x: number | string;
      if (!fx) x = '';
      else {
        const v = fx.values[i];
        if (v === null) continue;
        x = xAsCategory ? String(v) : (v as number);
      }
      const s = fs?.kind === 'number' && typeof fs.values[i] === 'number' ? (fs.values[i] as number) : undefined;
      points.push({ x, y, c: fc ? Math.max(0, colorLevels.indexOf(String(fc.values[i]))) : 0, size: s });
    }
    return { title: pl, points };
  });
  return {
    kind: xAsCategory ? 'categories' : 'scatter',
    panels,
    colorLevels,
    xLevels: fx ? xLevels : [''],
    xName: fx?.name ?? '',
    yName: fy.name,
  };
}

/** Least-squares line through points, or null with fewer than two distinct X. */
export function lineFit(pts: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  const n = pts.length;
  if (n < 2) return null;
  const mx = pts.reduce((a, p) => a + p.x, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pts) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  if (!sxx) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}
