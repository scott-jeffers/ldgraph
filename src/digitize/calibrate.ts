/**
 * Reading numbers off a picture of a graph (manual digitising). The person marks two known
 * values on each axis; every clicked point is then mapped from picture pixels to data values
 * by linear interpolation along that axis, or along log10 of the values for a log axis. This
 * is the standard two-point calibration used by plot digitisers (see Rohatgi, WebPlotDigitizer
 * documentation, "2D (X-Y) Plot" calibration; and Tummers, "DataThief" manual).
 *
 * X values come from the horizontal pixel position and Y values from the vertical one, so the
 * picture must be upright (not rotated or skewed).
 */

import { msg } from '../i18n';

export interface AxisCal {
  /** Pixel positions of the two marks along this axis (x for the X axis, y for the Y axis). */
  p1: number;
  p2: number;
  /** The data values written at those marks. */
  v1: number;
  v2: number;
  log: boolean;
}

export function axisProblem(a: Partial<AxisCal>): string | null {
  if (a.p1 === undefined || a.p2 === undefined) return msg('Mark two points on the axis.');
  if (a.v1 === undefined || a.v2 === undefined || !Number.isFinite(a.v1) || !Number.isFinite(a.v2)) return msg('Type the value at each mark.');
  if (Math.abs(a.p2 - a.p1) < 2) return msg('Mark two points farther apart.');
  if (a.v1 === a.v2) return msg('The two marks need different values.');
  if (a.log && (a.v1 <= 0 || a.v2 <= 0)) return msg('A log axis needs values above zero.');
  return null;
}

const f = (v: number, log: boolean) => (log ? Math.log10(v) : v);
const fInv = (v: number, log: boolean) => (log ? 10 ** v : v);

/** The data value at pixel position p along a calibrated axis. */
export function toValue(p: number, a: AxisCal): number {
  const t = (p - a.p1) / (a.p2 - a.p1);
  return fInv(f(a.v1, a.log) + t * (f(a.v2, a.log) - f(a.v1, a.log)), a.log);
}

/** The pixel position of a data value (the inverse of toValue), for drawing a check grid. */
export function toPixel(v: number, a: AxisCal): number {
  return a.p1 + ((f(v, a.log) - f(a.v1, a.log)) / (f(a.v2, a.log) - f(a.v1, a.log))) * (a.p2 - a.p1);
}

/**
 * How finely one pixel resolves a value near p: half the change across one pixel. A sensible
 * number of significant figures follows from it, so 12.3456789 from a 400-pixel axis is kept
 * as 12.35, not passed off as more exact than a click can be.
 */
export function pixelStep(p: number, a: AxisCal): number {
  return Math.abs(toValue(p + 0.5, a) - toValue(p - 0.5, a));
}

/** Round a value to what one pixel can tell apart. */
export function roundToPixel(v: number, step: number): number {
  if (!Number.isFinite(v) || !(step > 0)) return v;
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const scale = 10 ** Math.min(12, digits);
  return Math.round(v * scale) / scale;
}

export interface Clicked {
  /** Picture pixels. */
  x: number;
  y: number;
  /** Which data set (0-based). */
  set: number;
}

export interface Read {
  x: number;
  y: number;
  set: number;
}

export function readPoints(pts: Clicked[], xa: AxisCal, ya: AxisCal): Read[] {
  return pts.map((p) => ({
    set: p.set,
    x: roundToPixel(toValue(p.x, xa), pixelStep(p.x, xa)),
    y: roundToPixel(toValue(p.y, ya), pixelStep(p.y, ya)),
  }));
}
