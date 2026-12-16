/**
 * Area under a curve by the trapezoid rule, as Prism computes it: on the mean Y at
 * each X, above a baseline, with the standard error from the replicates
 * (Gagnon and Peterson 1998) and a list of peaks.
 */
import { qt } from './distributions';

export interface AucPoint {
  x: number;
  mean: number;
  sd: number;
  n: number;
}

export interface Peak {
  startX: number;
  endX: number;
  peakX: number;
  peakY: number;
  area: number;
  /** Share of the total peak area, in percent. */
  percent: number;
}

export interface AucResult {
  baseline: number;
  totalArea: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  df: number;
  totalPeakArea: number;
  peaks: Peak[];
  nPoints: number;
}

/** Points must be sorted by X. Peaks below `minHeight` (fraction of the tallest Y above baseline) are ignored, Prism's default being 10%. */
export function areaUnderCurve(pts: readonly AucPoint[], baseline = 0, minHeightFraction = 0.1, confidence = 0.95): AucResult {
  if (pts.length < 2) throw new Error('Area under the curve needs at least two X values.');
  const ys = pts.map((p) => p.mean - baseline);
  let total = 0;
  const w = new Array<number>(pts.length).fill(0);
  for (let i = 0; i + 1 < pts.length; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    total += (dx * (ys[i] + ys[i + 1])) / 2;
    w[i] += dx / 2;
    w[i + 1] += dx / 2;
  }
  let v = 0;
  let df = 0;
  pts.forEach((p, i) => {
    if (p.n > 1) {
      v += (w[i] * w[i] * p.sd * p.sd) / p.n;
      df += p.n - 1;
    }
  });
  const se = Math.sqrt(v);
  const tc = df > 0 ? qt(1 - (1 - confidence) / 2, df) : NaN;

  // Peaks: runs where the curve is above the baseline; crossings are interpolated.
  const peaks: Omit<Peak, 'percent'>[] = [];
  const tallest = Math.max(0, ...ys);
  let cur: Omit<Peak, 'percent'> | null = null;
  for (let i = 0; i < pts.length; i++) {
    const y = ys[i];
    if (y > 0) {
      if (!cur) {
        const sx = i > 0 && ys[i - 1] < 0 ? pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * -ys[i - 1]) / (y - ys[i - 1]) : pts[i].x;
        cur = { startX: sx, endX: pts[i].x, peakX: pts[i].x, peakY: pts[i].mean, area: 0 };
        if (i > 0 && ys[i - 1] <= 0) cur.area += ((pts[i].x - sx) * y) / 2;
      }
      if (pts[i].mean > cur.peakY) {
        cur.peakY = pts[i].mean;
        cur.peakX = pts[i].x;
      }
      if (i + 1 < pts.length) {
        const y2 = ys[i + 1];
        if (y2 > 0) cur.area += ((pts[i + 1].x - pts[i].x) * (y + y2)) / 2;
        else {
          const ex = pts[i].x + ((pts[i + 1].x - pts[i].x) * y) / (y - y2);
          cur.area += ((ex - pts[i].x) * y) / 2;
          cur.endX = ex;
          peaks.push(cur);
          cur = null;
        }
      } else {
        cur.endX = pts[i].x;
        peaks.push(cur);
        cur = null;
      }
    }
  }
  const kept = peaks.filter((p) => p.peakY - baseline >= minHeightFraction * tallest);
  const totalPeakArea = kept.reduce((s, p) => s + p.area, 0);
  return {
    baseline,
    totalArea: total,
    se,
    ciLow: total - tc * se,
    ciHigh: total + tc * se,
    df,
    totalPeakArea,
    peaks: kept.map((p) => ({ ...p, percent: totalPeakArea > 0 ? (100 * p.area) / totalPeakArea : 0 })),
    nPoints: pts.length,
  };
}
