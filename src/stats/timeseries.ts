/**
 * Time series basics (Box, Jenkins, Reinsel & Ljung, Time Series Analysis, 5th ed., 2015):
 * the sample autocorrelation function with Bartlett's 95% limits, the partial autocorrelation
 * function from the Yule-Walker equations with adjusted (n − k) autocovariances solved by the
 * Durbin-Levinson recursion, the Ljung-Box portmanteau test (Ljung & Box 1978, Biometrika 65:297),
 * classical additive decomposition by centered moving averages (Kendall & Stuart), and an
 * autoregressive AR(p) model fitted by conditional least squares with the order chosen by AIC on
 * a common sample, forecast with 95% prediction intervals from its psi weights.
 */
import { chiSqUpper, qnorm } from './distributions';
import { invert, ols } from './linalg';

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

/** r[0..nlags]; r[0] = 1. */
export function acf(x: number[], nlags: number): number[] {
  const m = mean(x);
  const d = x.map((v) => v - m);
  const c0 = d.reduce((s, v) => s + v * v, 0);
  return Array.from({ length: nlags + 1 }, (_, k) => d.slice(0, d.length - k).reduce((s, v, i) => s + v * d[i + k], 0) / c0);
}

/** Bartlett half-widths of the 95% limits for r[1..nlags] (r[0] gets 0). */
export function acfLimits(r: number[], n: number): number[] {
  const z = qnorm(0.975);
  let cum = 0;
  return r.map((rk, k) => {
    if (k === 0) return 0;
    const w = z * Math.sqrt((1 + 2 * cum) / n);
    cum += rk * rk;
    return w;
  });
}

/** Partial autocorrelations p[0..nlags] (p[0] = 1), Yule-Walker with adjusted autocovariances. */
export function pacf(x: number[], nlags: number): number[] {
  const n = x.length;
  const m = mean(x);
  const d = x.map((v) => v - m);
  const g = Array.from({ length: nlags + 1 }, (_, k) => d.slice(0, n - k).reduce((s, v, i) => s + v * d[i + k], 0) / (n - k));
  const r = g.map((v) => v / g[0]);
  const out = [1];
  let phi: number[] = [];
  for (let k = 1; k <= nlags; k++) {
    const num = r[k] - phi.reduce((s, p, j) => s + p * r[k - 1 - j], 0);
    const den = 1 - phi.reduce((s, p, j) => s + p * r[j + 1], 0);
    const pkk = num / den;
    phi = [...phi.map((p, j) => p - pkk * phi[k - 2 - j]), pkk];
    out.push(pkk);
  }
  return out;
}

export function ljungBox(x: number[], lag: number): { Q: number; df: number; p: number } {
  const n = x.length;
  const r = acf(x, lag);
  let s = 0;
  for (let k = 1; k <= lag; k++) s += (r[k] * r[k]) / (n - k);
  const Q = n * (n + 2) * s;
  return { Q, df: lag, p: chiSqUpper(Q, lag) };
}

export interface Decomposition {
  period: number;
  trend: (number | null)[];
  seasonal: number[];
  resid: (number | null)[];
  /** One seasonal index per position in the cycle, summing to zero. */
  indices: number[];
}

/** Classical additive decomposition with a centered moving average of one period. */
export function decompose(x: number[], period: number): Decomposition {
  const n = x.length;
  if (period < 2) throw new Error('The season length must be 2 or more.');
  if (n < 2 * period) throw new Error('Decomposition needs at least two full seasons of data.');
  const w = period % 2 === 0 ? [0.5, ...new Array<number>(period - 1).fill(1), 0.5].map((v) => v / period) : new Array<number>(period).fill(1 / period);
  const h = (w.length - 1) / 2;
  const trend = x.map((_, t) => (t - h < 0 || t + h >= n ? null : w.reduce((s, wi, j) => s + wi * x[t - h + j], 0)));
  const sums = new Array<number>(period).fill(0);
  const counts = new Array<number>(period).fill(0);
  trend.forEach((tr, t) => {
    if (tr == null) return;
    sums[t % period] += x[t] - tr;
    counts[t % period]++;
  });
  const avg = sums.map((s, i) => s / counts[i]);
  const am = mean(avg);
  const indices = avg.map((v) => v - am);
  const seasonal = x.map((_, t) => indices[t % period]);
  return { period, trend, seasonal, indices, resid: x.map((v, t) => (trend[t] == null ? null : v - trend[t]! - seasonal[t])) };
}

export interface ArModel {
  p: number;
  /** Constant then phi_1..phi_p. */
  params: number[];
  se: number[];
  sigma2: number;
  nobs: number;
  aic: number;
  /** AIC of each order 0..maxLag on the common sample. */
  aicByOrder: number[];
  forecast: { h: number; mean: number; lower: number; upper: number }[];
  fitted: (number | null)[];
}

function arDesign(x: number[], p: number, start: number) {
  const X: number[][] = [];
  const y: number[] = [];
  for (let t = start; t < x.length; t++) {
    X.push([1, ...Array.from({ length: p }, (_, j) => x[t - 1 - j])]);
    y.push(x[t]);
  }
  return { X, y };
}

/** AR(p) with a constant, by conditional least squares. Without p, chooses 0..maxLag by AIC. */
export function arModel(x: number[], p?: number, maxLag?: number, horizon = 12): ArModel {
  const n = x.length;
  const maxL = Math.max(0, Math.min(maxLag ?? Math.floor(10 * Math.log10(n)), n - 3));
  const aicByOrder: number[] = [];
  let order = p ?? 0;
  if (p == null) {
    let best = Infinity;
    for (let k = 0; k <= maxL; k++) {
      const { X, y } = arDesign(x, k, maxL);
      const { sse } = ols(X, y);
      const m = y.length;
      const aic = m * Math.log(sse / m) + 2 * (k + 2);
      aicByOrder.push(aic);
      if (aic < best - 1e-12) {
        best = aic;
        order = k;
      }
    }
  }
  if (order >= n - 2) throw new Error('The series is too short for that many lags.');
  const { X, y } = arDesign(x, order, order);
  const { beta, sse } = ols(X, y);
  const nobs = y.length;
  const sigma2 = sse / nobs;
  // Standard errors from sigma² (XᵀX)⁻¹ with sigma² = SSR / nobs (conditional maximum likelihood).
  const k = order + 1;
  const XtX = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(XtX);
  if (!inv) throw new Error('The lagged values are collinear: is the series constant?');
  const se = beta.map((_, i) => Math.sqrt((sigma2 * inv[i][i])));
  const aic = nobs * Math.log(sigma2) + 2 * (k + 1);
  // Forecasts and psi weights.
  const phi = beta.slice(1);
  const hist = [...x];
  const psi = [1];
  for (let j = 1; j < horizon; j++) psi.push(phi.reduce((s, ph, i) => s + (j - 1 - i >= 0 ? ph * psi[j - 1 - i] : 0), 0));
  const z = qnorm(0.975);
  const forecast = Array.from({ length: horizon }, (_, hh) => {
    const t = hist.length;
    const f = beta[0] + phi.reduce((s, ph, i) => s + ph * hist[t - 1 - i], 0);
    hist.push(f);
    const sd = Math.sqrt(sigma2 * psi.slice(0, hh + 1).reduce((s, v) => s + v * v, 0));
    return { h: hh + 1, mean: f, lower: f - z * sd, upper: f + z * sd };
  });
  const fitted = x.map((_, t) => (t < order ? null : beta[0] + phi.reduce((s, ph, i) => s + ph * x[t - 1 - i], 0)));
  return { p: order, params: beta, se, sigma2, nobs, aic, aicByOrder, forecast, fitted };
}

