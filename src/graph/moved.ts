/**
 * Labels the person dragged: the title, legend, axis titles and comparison brackets.
 * Offsets are fractions of the graph's width and height, so a moved legend stays in the
 * same corner when the graph is resized. GraphSVG sets the current graph before drawing.
 */
import type { GraphOptions, MovablePart } from '../model/types';

let MOVED: GraphOptions['moved'] = undefined;
let W = 0;
let H = 0;

export function setMoved(o: GraphOptions, w: number, h: number) {
  MOVED = o.moved;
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
  return null;
}

/**
 * A dragged offset, snapped back to the usual place when within `tol` of it (fractions).
 * Brackets only move up and down.
 */
export function snapMove(part: MovablePart, dx: number, dy: number, snap: boolean, tol = 0.012): [number, number] {
  let x = part === 'brackets' ? 0 : dx;
  let y = dy;
  if (snap) {
    if (Math.abs(x) < tol) x = 0;
    if (Math.abs(y) < tol) y = 0;
  }
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return [r(x), r(y)];
}
