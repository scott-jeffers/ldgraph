/** Pearson and Spearman correlation, with Fisher z confidence intervals. */
import { mean } from './descriptive';
import { qnorm, tTwoTailed } from './distributions';
import { rank } from './nonparametric';

export interface CorrelationResult {
  n: number;
  r: number;
  rSquared: number;
  ciLow: number;
  ciHigh: number;
  t: number;
  df: number;
  p: number;
}

function pairs(xs: ReadonlyArray<number | null>, ys: ReadonlyArray<number | null>): [number[], number[]] {
  const a: number[] = [];
  const b: number[] = [];
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x === null || y === null || x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    a.push(x);
    b.push(y);
  }
  return [a, b];
}

function pearsonCore(x: number[], y: number[]): number {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) throw new Error('A variable has no variation, so correlation is undefined.');
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

function result(r: number, n: number, confidence: number): CorrelationResult {
  const df = n - 2;
  const t = Math.abs(r) === 1 ? Infinity * Math.sign(r) : (r * Math.sqrt(df)) / Math.sqrt(1 - r * r);
  const p = Math.abs(r) === 1 ? 0 : tTwoTailed(t, df);
  let ciLow = NaN, ciHigh = NaN;
  if (n > 3 && Math.abs(r) < 1) {
    const z = Math.atanh(r);
    const h = qnorm(1 - (1 - confidence) / 2) / Math.sqrt(n - 3);
    ciLow = Math.tanh(z - h);
    ciHigh = Math.tanh(z + h);
  }
  return { n, r, rSquared: r * r, ciLow, ciHigh, t, df, p };
}

/** Pearson r. P from the t distribution with n − 2 df; CI from Fisher's z. */
export function pearson(xs: ReadonlyArray<number | null>, ys: ReadonlyArray<number | null>, confidence = 0.95): CorrelationResult {
  const [x, y] = pairs(xs, ys);
  if (x.length < 3) throw new Error('Correlation needs at least three XY pairs.');
  return result(pearsonCore(x, y), x.length, confidence);
}

/** Spearman rank correlation. P from the t approximation; CI from Fisher's z on rs. */
export function spearman(xs: ReadonlyArray<number | null>, ys: ReadonlyArray<number | null>, confidence = 0.95): CorrelationResult {
  const [x, y] = pairs(xs, ys);
  if (x.length < 3) throw new Error('Correlation needs at least three XY pairs.');
  return result(pearsonCore(rank(x).ranks, rank(y).ranks), x.length, confidence);
}

