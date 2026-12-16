import { msg } from '../i18n';
/**
 * Resizing a graph by dragging its frame, like a picture in a slide or drawing program.
 * Corner handles change both sides (keeping the shape when the lock is on), edge handles
 * change one. Widths snap to common journal column widths; sizes round to whole millimetres.
 * Text keeps its point size unless asked to scale, because journals ask for text at a set
 * size in the printed figure.
 */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export const MIN_MM = 30;
export const MAX_MM = 250;

/** Typical journal figure widths (single column, one and a half, full page). */
export const WIDTH_SNAPS = [
  { mm: 85, label: msg('1 column') },
  { mm: 114, label: msg('1.5 column') },
  { mm: 175, label: msg('2 column') },
];
const SNAP_TOL = 2;

export interface ResizeResult {
  w: number;
  h: number;
  /** The journal width it snapped to, if any. */
  snap?: string;
}

const clamp = (v: number) => Math.max(MIN_MM, Math.min(MAX_MM, v));

/**
 * The new size after dragging `handle` by (dx, dy) mm on screen, from a graph of w × h mm.
 * `lock` keeps the shape on corner drags; `snap` is off while Alt is held.
 */
export function resizeBy(w: number, h: number, handle: Handle, dx: number, dy: number, lock: boolean, snap = true): ResizeResult {
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  let nw = w + sx * dx;
  let nh = h + sy * dy;
  const corner = sx !== 0 && sy !== 0;
  if (corner && lock) {
    // Follow whichever side moved further, relative to its size.
    const k = Math.abs(nw / w - 1) >= Math.abs(nh / h - 1) ? nw / w : nh / h;
    const kk = Math.max(MIN_MM / Math.min(w, h), Math.min(MAX_MM / Math.max(w, h), k));
    nw = w * kk;
    nh = h * kk;
  }
  nw = clamp(nw);
  nh = clamp(nh);
  let label: string | undefined;
  if (snap && sx !== 0) {
    const hit = WIDTH_SNAPS.find((s) => Math.abs(nw - s.mm) <= SNAP_TOL);
    if (hit) {
      if (corner && lock) nh = clamp((nh * hit.mm) / nw);
      nw = hit.mm;
      label = hit.label;
    }
  }
  return { w: Math.round(nw), h: Math.round(nh), snap: label };
}

/** The journal width a size matches exactly, for the readout. */
export function widthLabel(w: number): string | undefined {
  return WIDTH_SNAPS.find((s) => s.mm === w)?.label;
}

/** Text size after resizing with "scale text" on: in proportion to the width, to the nearest half point. */
export function scaledFont(pt: number, w0: number, w1: number): number {
  return Math.max(5, Math.min(24, Math.round(((pt * w1) / w0) * 2) / 2));
}

/** The smallest plot area, in mm. */
export const MIN_PLOT_MM = 10;

/**
 * Resizing only the plot area: the axes, labels, legend and title keep their size and the
 * graph grows or shrinks around the plot by the same amount. Returns the new graph size and
 * the new plot size, in whole millimetres.
 */
export function resizePlotBy(
  graph: { w: number; h: number },
  plot: { w: number; h: number },
  handle: Handle,
  dx: number,
  dy: number,
  lock: boolean,
): ResizeResult & { plotW: number; plotH: number } {
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  let pw = plot.w + sx * dx;
  let ph = plot.h + sy * dy;
  if (sx !== 0 && sy !== 0 && lock) {
    const k = Math.abs(pw / plot.w - 1) >= Math.abs(ph / plot.h - 1) ? pw / plot.w : ph / plot.h;
    pw = plot.w * k;
    ph = plot.h * k;
  }
  // The margins around the plot stay as they are, so the graph limits bound the plot too.
  const mw = graph.w - plot.w;
  const mh = graph.h - plot.h;
  pw = Math.max(MIN_PLOT_MM, Math.min(MAX_MM - mw, Math.max(MIN_MM - mw, pw)));
  ph = Math.max(MIN_PLOT_MM, Math.min(MAX_MM - mh, Math.max(MIN_MM - mh, ph)));
  const w = clamp(Math.round(mw + pw));
  const h = clamp(Math.round(mh + ph));
  return { w, h, plotW: Math.round((w - mw) * 10) / 10, plotH: Math.round((h - mh) * 10) / 10 };
}
