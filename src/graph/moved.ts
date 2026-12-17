/**
 * Labels the person dragged: the title, legend, axis titles, comparison brackets, the fit
 * equation, the number-at-risk table, and a forest plot's row labels and value column.
 * Offsets are fractions of the graph's width and height, so a moved legend stays in the
 * same corner when the graph is resized. GraphSVG sets the current graph before drawing.
 */
import type { GraphOptions, MovablePart } from '../model/types';

let MOVED: GraphOptions['moved'] = undefined;
let ENTRIES: GraphOptions['legendMoved'] = undefined;
let W = 0;
let H = 0;

export function setMoved(o: GraphOptions, w: number, h: number) {
  MOVED = o.moved;
  ENTRIES = o.legendMoved;
  W = w;
  H = h;
}

/** The SVG transform for a moved part, or undefined where it sits in its usual place. */
export function mv(part: MovablePart): string | undefined {
  const d = MOVED?.[part];
  if (!d || (!d[0] && !d[1])) return undefined;
  return `translate(${(d[0] * W).toFixed(2)},${(d[1] * H).toFixed(2)})`;
}

/** A moved part's transform followed by its usual one. */
export function withMove(part: MovablePart, base: string): string {
  const m = mv(part);
  return m ? `${m} ${base}` : base;
}

/** The parts that can be dragged, by the data-el they are drawn with. */
export function movablePart(el: string, isLabel?: boolean): MovablePart | null {
  if (el === 'title') return 'title';
  if (el === 'legend') return 'legend';
  if (el === 'y-title') return 'yTitle';
  if (el === 'axis-x' && isLabel) return 'xTitle';
  if (el === 'bracket') return 'brackets';
  if (el === 'y2-title') return 'y2Title';
  if (el === 'equation') return 'equation';
  if (el === 'at-risk') return 'atRisk';
  if (el === 'row-labels') return 'rowLabels';
  if (el === 'values') return 'values';
  return null;
}

/**
 * A dragged offset, snapped back to the usual place when within `tol` of it (fractions).
 * Brackets and the number-at-risk table only move up and down; row labels and values only sideways.
 */
export function snapMove(part: MovablePart, dx: number, dy: number, snap: boolean, tol = 0.012): [number, number] {
  // Brackets and the number-at-risk table only move up and down, since they line up with
  // the groups or ticks above them; a forest plot's row labels and values only move sideways,
  // since each lines up with its row.
  let x = part === 'brackets' || part === 'atRisk' ? 0 : dx;
  let y = part === 'rowLabels' || part === 'values' ? 0 : dy;
  if (snap) {
    if (Math.abs(x) < tol) x = 0;
    if (Math.abs(y) < tol) y = 0;
  }
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return [r(x), r(y)];
}

/** Key of one legend entry: "i2" for data set 3, "r0" for the first row. */
export const entryKey = (s: { i?: number; row?: number }): string | null => (s.i !== undefined ? `i${s.i}` : s.row !== undefined ? `r${s.row}` : null);

/** A legend entry's own transform, after any offset it was dragged by inside the legend. */
export function legendAt(key: string, base: string): string {
  const d = ENTRIES?.[key];
  if (!d || (!d[0] && !d[1])) return base;
  return `translate(${(d[0] * W).toFixed(2)},${(d[1] * H).toFixed(2)}) ${base}`;
}
