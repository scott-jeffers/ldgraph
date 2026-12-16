import { qt } from './distributions';

export interface Descriptives {
  n: number;
  mean: number;
  sd: number;
  sem: number;
  min: number;
  max: number;
  median: number;
  q1: number;
  q3: number;
  ciLow: number;
  ciHigh: number;
  cv: number;
  sum: number;
}

/** Keep only finite numbers (blank cells are excluded, as in a lab spreadsheet). */
export function clean(values: ReadonlyArray<number | null | undefined>): number[] {
  const out: number[] = [];
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
  return out;
}

export function mean(xs: readonly number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Sum of squared deviations from the mean, two-pass for accuracy. */
export function ss(xs: readonly number[], m = mean(xs)): number {
  let s = 0;
  let c = 0;
  for (const x of xs) {
    const d = x - m;
    s += d * d;
    c += d;
  }
  return s - (c * c) / xs.length;
}

export function variance(xs: readonly number[]): number {
  return xs.length < 2 ? NaN : ss(xs) / (xs.length - 1);
}

export function sd(xs: readonly number[]): number {
  return Math.sqrt(variance(xs));
}

/**
 * Percentile with the (n+1)p rule (Hyndman & Fan type 6), which is the convention
 * used by most biostatistics packages for quartiles.
 */
export function percentile(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  if (n === 1) return sorted[0];
  const h = (n + 1) * p;
  if (h <= 1) return sorted[0];
  if (h >= n) return sorted[n - 1];
  const lo = Math.floor(h);
  return sorted[lo - 1] + (h - lo) * (sorted[lo] - sorted[lo - 1]);
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return percentile(s, 0.5);
}

export function describe(values: ReadonlyArray<number | null | undefined>): Descriptives {
  const xs = clean(values);
  const n = xs.length;
  const sorted = [...xs].sort((a, b) => a - b);
  const m = n ? mean(xs) : NaN;
  const s = n > 1 ? Math.sqrt(ss(xs, m) / (n - 1)) : NaN;
  const sem = s / Math.sqrt(n);
  const tcrit = n > 1 ? qt(0.975, n - 1) : NaN;
  return {
    n,
    mean: m,
    sd: s,
    sem,
    min: n ? sorted[0] : NaN,
    max: n ? sorted[n - 1] : NaN,
    median: percentile(sorted, 0.5),
    q1: percentile(sorted, 0.25),
    q3: percentile(sorted, 0.75),
    ciLow: m - tcrit * sem,
    ciHigh: m + tcrit * sem,
    cv: (100 * s) / m,
    sum: xs.reduce((a, b) => a + b, 0),
  };
}
