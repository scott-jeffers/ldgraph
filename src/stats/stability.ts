/**
 * Stability analysis and shelf life by ICH Q1E (2003), Evaluation of Stability Data, appendix B:
 * a linear regression of the attribute on time for each batch; batches are pooled when an
 * analysis of covariance finds no difference in slopes, then none in intercepts, at the 0.25
 * level; the shelf life is the earliest time at which the one-sided 95% confidence bound of the
 * mean (lower for a falling attribute such as assay, upper for a rising one such as a
 * degradant, both at 97.5% when there are two limits) meets the acceptance criterion.
 * Both ANCOVA tests use the residual mean square of the model with separate slopes, as in a
 * sequential (Type I) ANOVA of time, batch and batch × time.
 */
import { fUpper, qt } from './distributions';
import { invert } from './linalg';

export interface StabilityBatch {
  name: string;
  pts: [number, number][];
}

export type StabilityModel = 'separate' | 'commonSlope' | 'pooled';

interface Fit {
  beta: number[];
  xtxInv: number[][];
  sse: number;
  df: number;
}

function fit(X: number[][], y: number[]): Fit {
  const p = X[0].length;
  const xtx = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(xtx);
  if (!inv) throw new Error('The model could not be fit: check that each batch has at least two different times.');
  const xty = Array.from({ length: p }, (_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * xty[j], 0));
  const sse = X.reduce((s, r, i) => s + (y[i] - r.reduce((u, v, j) => u + v * beta[j], 0)) ** 2, 0);
  return { beta, xtxInv: inv, sse, df: y.length - p };
}

export interface StabilityResult {
  model: StabilityModel;
  /** ANCOVA: batch × time (slopes) and batch (intercepts), with the full model's residual. */
  anova: { source: string; ss: number; df: number; ms: number; F?: number; p?: number }[];
  pSlopes: number;
  pIntercepts: number;
  /** Fitted line of each batch under the chosen model. */
  lines: { name: string; intercept: number; slope: number }[];
  mse: number;
  df: number;
  /** One-sided confidence level of each bound (0.95, or 0.975 with two limits). */
  level: number;
  /** Shelf life of each batch (one entry when pooled), with the limit that sets it. */
  shelf: { name: string; time: number; limit: 'lower' | 'upper' | null; beyond: boolean }[];
  shelfLife: number;
  beyond: boolean;
  maxTime: number;
  /** The confidence bound of a batch's mean at time x (lower and upper). */
  bounds: (batch: number, x: number) => { fit: number; lower: number; upper: number };
}

/**
 * @param lower acceptance criterion below which the attribute must not fall
 * @param upper acceptance criterion above which it must not rise
 * @param horizon how far past the last time to search for the crossing (multiple of the longest time)
 */
export function stability(batches: StabilityBatch[], lower?: number, upper?: number, poolAlpha = 0.25, horizon = 5): StabilityResult {
  const B = batches.filter((b) => b.pts.length > 0);
  const k = B.length;
  if (!k) throw new Error('Enter results at two or more times.');
  if (lower == null && upper == null) throw new Error('Enter the acceptance criterion: a lower limit, an upper limit, or both.');
  if (lower != null && upper != null && !(lower < upper)) throw new Error('The lower limit must be below the upper limit.');
  for (const b of B) if (new Set(b.pts.map((p) => p[0])).size < 2) throw new Error(`${b.name} needs results at two or more times.`);
  const rows = B.flatMap((b, i) => b.pts.map(([x, y]) => ({ i, x, y })));
  const y = rows.map((r) => r.y);
  const dummies = (i: number) => B.map((_, j) => (j === i ? 1 : 0));
  const full = fit(
    rows.map((r) => [...dummies(r.i), ...B.map((_, j) => (j === r.i ? r.x : 0))]),
    y,
  );
  if (full.df < 1) throw new Error('There are too few results to estimate the scatter about the lines.');
  const common = k > 1 ? fit(rows.map((r) => [...dummies(r.i), r.x]), y) : full;
  const pooled = fit(rows.map((r) => [1, r.x]), y);
  const msE = full.sse / full.df;
  const anova: StabilityResult['anova'] = [];
  let pSlopes = NaN;
  let pIntercepts = NaN;
  if (k > 1) {
    const ssSlope = common.sse - full.sse;
    const ssInt = pooled.sse - common.sse;
    const fS = ssSlope / (k - 1) / msE;
    const fI = ssInt / (k - 1) / msE;
    pSlopes = fUpper(fS, k - 1, full.df);
    pIntercepts = fUpper(fI, k - 1, full.df);
    const sst = y.reduce((s, v) => s + (v - y.reduce((a, b) => a + b, 0) / y.length) ** 2, 0);
    anova.push(
      { source: 'Time', ss: sst - pooled.sse, df: 1, ms: sst - pooled.sse, F: (sst - pooled.sse) / msE, p: fUpper((sst - pooled.sse) / msE, 1, full.df) },
      { source: 'Batch (intercepts)', ss: ssInt, df: k - 1, ms: ssInt / (k - 1), F: fI, p: pIntercepts },
      { source: 'Batch × Time (slopes)', ss: ssSlope, df: k - 1, ms: ssSlope / (k - 1), F: fS, p: pSlopes },
      { source: 'Residual', ss: full.sse, df: full.df, ms: msE },
      { source: 'Total', ss: sst, df: y.length - 1, ms: NaN },
    );
  }
  const model: StabilityModel = k === 1 ? 'pooled' : pSlopes < poolAlpha ? 'separate' : pIntercepts < poolAlpha ? 'commonSlope' : 'pooled';
  const chosen = model === 'separate' ? full : model === 'commonSlope' ? common : pooled;
  const xrow = (i: number, x: number) =>
    model === 'separate' ? [...dummies(i), ...B.map((_, j) => (j === i ? x : 0))] : model === 'commonSlope' ? [...dummies(i), x] : [1, x];
  const lines = B.map((b, i) => {
    const a = xrow(i, 0);
    const c = xrow(i, 1);
    const at = (r: number[]) => r.reduce((s, v, j) => s + v * chosen.beta[j], 0);
    return { name: b.name, intercept: at(a), slope: at(c) - at(a) };
  });
  const mse = chosen.sse / chosen.df;
  const level = lower != null && upper != null ? 0.975 : 0.95;
  const tq = qt(level, chosen.df);
  const bounds = (i: number, x: number) => {
    const r = xrow(i, x);
    const f = r.reduce((s, v, j) => s + v * chosen.beta[j], 0);
    const v = r.reduce((s, a, u) => s + a * r.reduce((w, b, q) => w + b * chosen.xtxInv[u][q], 0), 0) * mse;
    const h = tq * Math.sqrt(Math.max(0, v));
    return { fit: f, lower: f - h, upper: f + h };
  };
  const maxTime = Math.max(...rows.map((r) => r.x));
  const end = maxTime * horizon;
  // Margin to the nearer limit: positive while inside; the shelf life is where it first reaches 0.
  const margin = (i: number, x: number) => {
    const b = bounds(i, x);
    return Math.min(lower != null ? b.lower - lower : Infinity, upper != null ? upper - b.upper : Infinity);
  };
  const crossing = (i: number) => {
    if (margin(i, 0) <= 0) return { time: 0, beyond: false };
    const steps = 2000;
    let prev = 0;
    for (let s = 1; s <= steps; s++) {
      const x = (end * s) / steps;
      if (margin(i, x) <= 0) {
        let lo = prev;
        let hi = x;
        for (let q = 0; q < 80; q++) {
          const mid = (lo + hi) / 2;
          if (margin(i, mid) > 0) lo = mid;
          else hi = mid;
        }
        return { time: (lo + hi) / 2, beyond: false };
      }
      prev = x;
    }
    return { time: end, beyond: true };
  };
  const which = (i: number, x: number): 'lower' | 'upper' | null => {
    const b = bounds(i, x);
    if (lower == null) return 'upper';
    if (upper == null) return 'lower';
    return b.lower - lower <= upper - b.upper ? 'lower' : 'upper';
  };
  const idx = model === 'pooled' ? [0] : B.map((_, i) => i);
  const shelf = idx.map((i) => {
    const c = crossing(i);
    return { name: model === 'pooled' ? 'All batches' : B[i].name, time: c.time, limit: c.beyond ? null : which(i, c.time), beyond: c.beyond };
  });
  const worst = shelf.reduce((a, b) => (b.time < a.time ? b : a), shelf[0]);
  return { model, anova, pSlopes, pIntercepts, lines, mse, df: chosen.df, level, shelf, shelfLife: worst.time, beyond: worst.beyond, maxTime, bounds };
}
