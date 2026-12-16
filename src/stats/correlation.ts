/** Pearson, Spearman and Kendall correlation, with Fisher z confidence intervals. */
import { mean } from './descriptive';
import { pnormUpper, qnorm, tTwoTailed } from './distributions';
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


/** Ties: Σ t(t−1), Σ t(t−1)(t−2) and Σ t(t−1)(2t+5) over groups of tied values. */
function tieSums(v: number[]): [number, number, number] {
  const counts = new Map<number, number>();
  for (const x of v) counts.set(x, (counts.get(x) ?? 0) + 1);
  let a = 0, b = 0, c = 0;
  for (const t of counts.values()) {
    a += t * (t - 1);
    b += t * (t - 1) * (t - 2);
    c += t * (t - 1) * (2 * t + 5);
  }
  return [a, b, c];
}

/** P(number of inversions in a random permutation of n ≤ c), from the Mahonian distribution. */
function inversionCdf(n: number, c: number): number {
  let dist = [1];
  for (let i = 2; i <= n; i++) {
    const next = new Array<number>(dist.length + i - 1).fill(0);
    for (let k = 0; k < dist.length; k++) for (let j = 0; j < i; j++) next[k + j] += dist[k] / i;
    dist = next;
  }
  let s = 0;
  for (let k = 0; k <= c && k < dist.length; k++) s += dist[k];
  return s;
}

/**
 * Kendall's tau-b (Kendall 1945) with the tie-corrected normal approximation for P
 * (Kendall & Gibbons 1990, Rank Correlation Methods, 5th ed.), or the exact permutation
 * distribution when there are no ties and n ≤ 33.
 */
export function kendall(xs: ReadonlyArray<number | null>, ys: ReadonlyArray<number | null>): CorrelationResult {
  const [x, y] = pairs(xs, ys);
  const n = x.length;
  if (n < 3) throw new Error('Correlation needs at least three XY pairs.');
  let con = 0, dis = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const s = Math.sign(x[i] - x[j]) * Math.sign(y[i] - y[j]);
      if (s > 0) con++;
      else if (s < 0) dis++;
    }
  const n0 = (n * (n - 1)) / 2;
  const [xa, xb, xc] = tieSums(x);
  const [ya, yb, yc] = tieSums(y);
  const n1 = xa / 2;
  const n2 = ya / 2;
  if (n1 === n0 || n2 === n0) throw new Error('A variable has no variation, so correlation is undefined.');
  const tau = Math.max(-1, Math.min(1, (con - dis) / Math.sqrt((n0 - n1) * (n0 - n2))));
  let p: number;
  const noTies = xa === 0 && ya === 0;
  const cMin = Math.min(dis, n0 - dis);
  if (noTies && (n <= 33 || cMin <= 1)) {
    p = Math.min(1, 2 * inversionCdf(n, cMin));
  } else {
    const v =
      (n * (n - 1) * (2 * n + 5) - xc - yc) / 18 +
      (xa * ya) / (2 * n * (n - 1)) +
      (xb * yb) / (9 * n * (n - 1) * (n - 2));
    p = v > 0 ? 2 * pnormUpper(Math.abs(con - dis) / Math.sqrt(v)) : 1;
  }
  return { n, r: tau, rSquared: tau * tau, ciLow: NaN, ciHigh: NaN, t: NaN, df: NaN, p };
}
