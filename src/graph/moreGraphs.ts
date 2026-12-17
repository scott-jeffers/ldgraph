/**
 * Pure helpers for the heatmap, bubble and volcano graphs: the sequential color ramp,
 * the volcano classification and the bubble size scale. Kept apart from the drawing so
 * they are unit tested.
 */
import type { DataTable } from '../model/types';

/**
 * A one-hue sequential ramp in the hematoxylin blue of the Stain palette, light to dark,
 * stepped evenly in OKLCH lightness (0.96 to 0.30) at the palette color's own hue.
 * Sequential data takes one hue so the order reads in the color (never a rainbow).
 */
export const HEAT_RAMP = ['#EDF1FF', '#C1CCF2', '#97A8E4', '#6F83D4', '#4C5FBE', '#303E9A', '#1A226C'];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** The ramp color for t in [0, 1], interpolated between neighboring steps. */
export function heatColor(t: number): string {
  if (!Number.isFinite(t)) return '#FFFFFF';
  const u = Math.min(1, Math.max(0, t)) * (HEAT_RAMP.length - 1);
  const k = Math.min(HEAT_RAMP.length - 2, Math.floor(u));
  const f = u - k;
  const a = hex(HEAT_RAMP[k]);
  const b = hex(HEAT_RAMP[k + 1]);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * f).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Text that stays readable on a ramp color: white on the darker half, ink on the lighter. */
export function heatInk(t: number): string {
  return t > 0.5 ? '#FFFFFF' : '#1B1F2E';
}

export type VolcanoClass = 'up' | 'down' | 'none';

export interface VolcanoPoint {
  row: number;
  fc: number;
  p: number;
  /** −log10 P, the height on the graph. */
  y: number;
  cls: VolcanoClass;
}

export const VOLCANO_DEFAULT = { fcCut: 1, pCut: 0.05 };

/**
 * Pairs each row's effect (usually log2 fold change) with its P value. A row is notable
 * when P is below the cut-off and the effect is at least the effect cut-off in size.
 * Rows without both numbers, or with P outside (0, 1], are left out.
 */
export function volcanoPoints(t: DataTable, fcIdx: number, pIdx: number, fcCut: number, pCut: number): VolcanoPoint[] {
  const fcSet = t.datasets[fcIdx];
  const pSet = t.datasets[pIdx];
  if (!fcSet || !pSet || fcIdx === pIdx) return [];
  const n = Math.max(fcSet.values.length, pSet.values.length);
  const out: VolcanoPoint[] = [];
  for (let r = 0; r < n; r++) {
    const fc = fcSet.values[r]?.[0];
    const p = pSet.values[r]?.[0];
    if (fc == null || p == null || !Number.isFinite(fc) || !Number.isFinite(p) || p <= 0 || p > 1) continue;
    const notable = p < pCut && Math.abs(fc) >= fcCut;
    out.push({ row: r, fc, p, y: -Math.log10(p), cls: notable ? (fc > 0 ? 'up' : 'down') : 'none' });
  }
  return out;
}

export interface BubblePoint {
  row: number;
  x: number;
  y: number;
  size: number;
}

/** Rows with X, Y and size all present. Size must be zero or more: area stands for amount. */
export function bubblePoints(t: DataTable, xi: number, yi: number, si: number): BubblePoint[] {
  const get = (i: number, r: number) => t.datasets[i]?.values[r]?.[0];
  const n = Math.max(0, ...[xi, yi, si].map((i) => t.datasets[i]?.values.length ?? 0));
  const out: BubblePoint[] = [];
  for (let r = 0; r < n; r++) {
    const x = get(xi, r);
    const y = get(yi, r);
    const s = get(si, r);
    if ([x, y, s].some((v) => v == null || !Number.isFinite(v)) || s! < 0) continue;
    out.push({ row: r, x: x!, y: y!, size: s! });
  }
  return out;
}

/** The distinct times in a time variable, in order (for bubble plots that play through time). */
export function timeValues(t: DataTable, ti: number): number[] {
  const set = new Set<number>();
  for (const row of t.datasets[ti]?.values ?? []) {
    const v = row?.[0];
    if (v != null && Number.isFinite(v)) set.add(v);
  }
  return [...set].sort((a, b) => a - b);
}

/** The time a bubble plot shows: the saved one if the data has it, else the first. */
export function bubbleTime(t: DataTable, sel: { time?: number | null; at?: number | null } | undefined): { times: number[]; at: number } | null {
  if (sel?.time == null || !t.datasets[sel.time]) return null;
  const times = timeValues(t, sel.time);
  if (!times.length) return null;
  return { times, at: sel.at != null && times.includes(sel.at) ? sel.at : times[0] };
}

/** Bubble radius with area proportional to size, the largest bubble getting maxR. */
export function bubbleRadius(size: number, maxSize: number, maxR: number): number {
  if (!(maxSize > 0)) return maxR * 0.5;
  return maxR * Math.sqrt(Math.max(0, size) / maxSize);
}

/** Up to three round reference sizes for the bubble key, largest first, all within the data. */
export function bubbleKey(maxSize: number): number[] {
  if (!(maxSize > 0)) return [];
  const p = 10 ** Math.floor(Math.log10(maxSize));
  const top = [5, 2, 1].map((m) => m * p).find((v) => v <= maxSize) ?? p;
  return [top, top / 2, top / 4].map((v) => +v.toPrecision(3));
}
