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

/** Where a column can go. Across and Down split the data into a grid of small graphs. */
export type Zone = 'x' | 'y' | 'color' | 'across' | 'down' | 'size';
export const ZONES: Zone[] = ['x', 'y', 'color', 'size', 'across', 'down'];
export const ZONE_LABEL: Record<Zone, string> = {
  x: msg('X'),
  y: msg('Y'),
  color: msg('Color'),
  size: msg('Size'),
  across: msg('Split across'),
  down: msg('Split down'),
};

export type Mark = 'points' | 'line' | 'box' | 'bars' | 'hist';
export const MARKS: { id: Mark; label: string }[] = [
  { id: 'points', label: msg('Points') },
  { id: 'line', label: msg('Line') },
  { id: 'box', label: msg('Box') },
  { id: 'bars', label: msg('Bars') },
  { id: 'hist', label: msg('Histogram') },
];

export type Trend = 'none' | 'linear' | 'smooth';
export type ErrorKind = 'sd' | 'sem' | 'ci95' | 'none';
export type LevelOrder = 'data' | 'up' | 'down';

export interface Spec {
  x?: string;
  /** One or more number columns; several are drawn together, colored by column. */
  y: string[];
  color?: string;
  size?: string;
  across?: string;
  down?: string;
  mark: Mark;
  /** Draw every value on top of boxes, bars or lines of means. */
  points: boolean;
  trend: Trend;
  errors: ErrorKind;
  /** Bars: stack the colors instead of standing them side by side. */
  stacked: boolean;
  /** N, mean and median written in each panel. */
  caption: boolean;
  /** Panels share their axis ranges. */
  shared: boolean;
  palette: PaletteName;
  pointSize: number;
  /** Colors the person picked, by color level. */
  colors: Record<string, string>;
  /** Categories on X in table order, or by the mean of Y. */
  order: LevelOrder;
  /** Only records whose `key` value is one of `levels`. */
  keep?: { key: string; levels: string[] };
}

export const DEFAULT_SPEC: Spec = {
  y: [],
  mark: 'points',
  points: false,
  trend: 'none',
  errors: 'sd',
  stacked: false,
  caption: false,
  shared: true,
  palette: 'stain',
  pointSize: 3.5,
  colors: {},
  order: 'data',
};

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
  const seen = new Set<string>();
  for (const v of f.values) if (v !== null) seen.add(String(v));
  const list = [...seen];
  return list.every((s) => Number.isFinite(Number(s))) ? list.sort((a, b) => Number(a) - Number(b)) : list;
}

/** Few enough distinct numbers (years, doses) to read a number column as groups as it is. */
const FEW = 12;

const fmt = (v: number) => String(+v.toPrecision(3));

/**
 * How a column splits records into groups: text categories as they are, a number column with
 * few values by value, otherwise five groups of about equal size (by quintiles).
 */
export function grouping(f: Field): { levels: string[]; of: (i: number) => string | null } {
  if (f.kind === 'category' || levelsOf(f).length <= FEW) {
    return { levels: levelsOf(f), of: (i) => (f.values[i] === null ? null : String(f.values[i])) };
  }
  const nums = f.values.filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
  const q = (p: number) => nums[Math.min(nums.length - 1, Math.floor(p * nums.length))];
  const cuts = [...new Set([0.2, 0.4, 0.6, 0.8].map(q))];
  const edges = [nums[0], ...cuts, nums[nums.length - 1]];
  const levels = edges.slice(0, -1).map((lo, k) => `${fmt(lo)}–${fmt(edges[k + 1])}`);
  return {
    levels,
    of: (i) => {
      const v = f.values[i];
      if (typeof v !== 'number') return null;
      const k = cuts.findIndex((c) => v < c);
      return levels[k < 0 ? cuts.length : k];
    },
  };
}

export interface ViewPoint {
  /** A number on a numeric X axis, or the category label. */
  x: number | string;
  y: number;
  /** Index into colorLevels, or 0 with no color. */
  c: number;
  size?: number;
  /** Shading from 0 to 1 when Color is a number column. */
  shade?: number;
  /** The record this point came from, for hover labels. */
  rec: number;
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
  /** Split across and down: the panels form this grid, row by row. Absent: panels wrap. */
  grid?: { cols: (string | null)[]; rows: (string | null)[] };
  colorLevels: string[];
  /** Color is a number column: points are shaded from its smallest to its largest value. */
  shade?: { name: string; min: number; max: number };
  xLevels: string[];
  xName: string;
  yName: string;
  /** Histogram: the numeric field being counted. */
  histOf?: string;
  /** Things the view leaves out, for the person. */
  notes: string[];
}

const byKey = (fields: Field[], k?: string) => (k ? fields.find((f) => f.key === k) : undefined);

/** Where a dropped column most likely belongs, given what is filled already. */
export function guessZone(f: Field, spec: Spec): Zone {
  if (f.kind === 'number') {
    if (!spec.y.length) return 'y';
    if (!spec.x) return 'x';
    if (!spec.color) return 'color';
    return 'size';
  }
  if (!spec.x) return 'x';
  if (!spec.color) return 'color';
  if (!spec.across) return 'across';
  return 'down';
}

/** Put a column in a zone: it leaves the zone it was in, and Y can hold several. */
export function place(spec: Spec, zone: Zone, key: string | undefined, add = false): Spec {
  const next: Spec = { ...spec, y: spec.y.filter((k) => k !== key) };
  for (const z of ZONES) if (z !== 'y' && next[z] === key) delete next[z];
  if (zone === 'y') next.y = key ? (add ? [...next.y, key] : [key]) : [];
  else if (key) next[zone] = key;
  else delete next[zone];
  return next;
}

/** Which zone a column sits in, if any. */
export function zoneOf(spec: Spec, key: string): Zone | null {
  if (spec.y.includes(key)) return 'y';
  return ZONES.find((z) => z !== 'y' && spec[z] === key) ?? null;
}

/** Mean of each X category over the whole view, for ordering. */
function orderLevels(levels: string[], xOf: (i: number) => string | null, ys: number[][], n: number, order: LevelOrder): string[] {
  if (order === 'data') return levels;
  const sum = new Map<string, [number, number]>();
  for (let i = 0; i < n; i++) {
    const lv = xOf(i);
    if (lv === null) continue;
    for (const col of ys) {
      const v = col[i];
      if (!Number.isFinite(v)) continue;
      const s = sum.get(lv) ?? [0, 0];
      sum.set(lv, [s[0] + v, s[1] + 1]);
    }
  }
  const m = (lv: string) => {
    const s = sum.get(lv);
    return s && s[1] ? s[0] / s[1] : NaN;
  };
  return [...levels].sort((a, b) => (order === 'up' ? m(a) - m(b) : m(b) - m(a)));
}

/** What the filled zones make. */
export function buildView(fields: Field[], spec: Spec): View {
  const fx = byKey(fields, spec.x);
  const fys = spec.y.map((k) => byKey(fields, k)).filter((f): f is Field => !!f);
  const fy = fys[0];
  const fc = byKey(fields, spec.color);
  const fa = byKey(fields, spec.across);
  const fd = byKey(fields, spec.down);
  const fs = byKey(fields, spec.size);
  const fk = spec.keep ? byKey(fields, spec.keep.key) : undefined;
  const notes: string[] = [];
  const n = fields[0]?.values.length ?? 0;

  // Records the filter lets through.
  const keepG = fk ? grouping(fk) : null;
  const kept = (i: number) => !keepG || spec.keep!.levels.includes(keepG.of(i) ?? '\u0000');

  // Several Y columns are colored by column; a number on Color shades points.
  const multiY = fys.length > 1;
  if (multiY && fc) notes.push(msg('Color shows which Y column each value is from while Y holds several columns.'));
  const shadeColor = !multiY && fc?.kind === 'number' && levelsOf(fc).length > FEW;
  const colorG = !multiY && fc && !shadeColor ? grouping(fc) : null;
  const colorLevels = multiY ? fys.map((f) => f.name) : (colorG?.levels ?? []);
  let shade: View['shade'];
  if (shadeColor) {
    const vs = fc!.values.filter((v): v is number => typeof v === 'number');
    shade = { name: fc!.name, min: Math.min(...vs), max: Math.max(...vs) };
  }

  const acrossG = fa ? grouping(fa) : null;
  const downG = fd ? grouping(fd) : null;
  const cols: (string | null)[] = acrossG ? acrossG.levels : [null];
  const rows: (string | null)[] = downG ? downG.levels : [null];
  const cells: { a: string | null; d: string | null; title: string | null }[] = [];
  for (const d of rows) for (const a of cols) cells.push({ a, d, title: downG ? [d, a].filter((s) => s !== null).join(', ') : a });
  const grid = downG ? { cols, rows } : undefined;
  const inCell = (i: number, cell: { a: string | null; d: string | null }) =>
    (cell.a === null || acrossG!.of(i) === cell.a) && (cell.d === null || downG!.of(i) === cell.d);

  const base = { colorLevels, shade, grid, notes };
  const empty = (prompt: string): View => ({ kind: 'empty', prompt, panels: [], xLevels: [], xName: '', yName: '', ...base });
  const colorOf = (i: number, yk: number) => (multiY ? yk : colorG ? Math.max(0, colorG.levels.indexOf(colorG.of(i) ?? '')) : 0);
  const shadeOf = (i: number) => {
    if (!shade) return undefined;
    const v = fc!.values[i];
    return typeof v === 'number' ? (v - shade.min) / (shade.max - shade.min || 1) : undefined;
  };

  if (spec.mark === 'hist') {
    const f = fy ?? (fx?.kind === 'number' ? fx : undefined);
    if (!f) return empty(msg('A histogram counts a number column. Drop one on X or Y.'));
    const panels = cells.map((cell) => ({
      title: cell.title,
      points: Array.from({ length: n }, (_, i) => i)
        .filter((i) => typeof f.values[i] === 'number' && kept(i) && inCell(i, cell))
        .map((i) => ({ x: 0, y: f.values[i] as number, c: colorOf(i, 0), rec: i })),
    }));
    return { kind: 'hist', panels, xLevels: [], xName: f.name, yName: 'Count', histOf: f.key, ...base, colorLevels: multiY ? [] : colorLevels };
  }

  // A number alone on X: its spread, as a histogram, until Y is filled.
  if (!fy) {
    if (fx?.kind === 'number') return buildView(fields, { ...spec, mark: 'hist' });
    return empty(msg('Drop a number column on Y to start.'));
  }
  if (fys.some((f) => f.kind !== 'number')) return empty(msg('Y needs a number column. Put text categories on X, Color or the splits.'));

  // Box and bars want groups on X; a number column there is read as groups (years, doses).
  const xAsCategory = !fx || fx.kind === 'category' || spec.mark === 'box' || spec.mark === 'bars';
  const xG = fx && xAsCategory ? grouping(fx) : null;
  const yCols = fys.map((f) => f.values.map((v) => (typeof v === 'number' ? v : NaN)));
  const xLevels = xG ? orderLevels(xG.levels, xG.of, yCols, n, spec.order) : [];
  const panels: Panel[] = cells.map((cell) => {
    const points: ViewPoint[] = [];
    fys.forEach((f, yk) => {
      for (let i = 0; i < n; i++) {
        const y = f.values[i];
        if (typeof y !== 'number' || !kept(i) || !inCell(i, cell)) continue;
        let x: number | string;
        if (!fx) x = '';
        else if (xG) {
          const lv = xG.of(i);
          if (lv === null) continue;
          x = lv;
        } else {
          const v = fx.values[i];
          if (typeof v !== 'number') continue;
          x = v;
        }
        const s = fs?.kind === 'number' && typeof fs.values[i] === 'number' ? (fs.values[i] as number) : undefined;
        points.push({ x, y, c: colorOf(i, yk), size: s, shade: shadeOf(i), rec: i });
      }
    });
    return { title: cell.title, points };
  });
  return {
    kind: xAsCategory ? 'categories' : 'scatter',
    panels,
    xLevels: fx ? xLevels : [''],
    xName: fx?.name ?? '',
    yName: fys.map((f) => f.name).join(', '),
    ...base,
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

/** A label for one record, for hover: the first text column's value, else the row number. */
export function recordLabel(fields: Field[], rec: number): string {
  const f = fields.find((ff) => ff.kind === 'category' && ff.values[rec] !== null);
  return f ? String(f.values[rec]) : `Row ${rec + 1}`;
}
