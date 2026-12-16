import { clean, mean, ss, variance } from './descriptive';
import { fUpper, qt, tTwoTailed } from './distributions';

export type TTestKind = 'unpaired' | 'welch' | 'paired';

export interface TTestResult {
  kind: TTestKind;
  t: number;
  df: number;
  p: number;
  meanA: number;
  meanB: number;
  nA: number;
  nB: number;
  /** Difference reported as B minus A. */
  diff: number;
  diffSE: number;
  ciLow: number;
  ciHigh: number;
  rSquared: number;
  /** Two-tailed F test comparing variances (unpaired and Welch only). */
  fTest?: { F: number; dfn: number; dfd: number; p: number };
  /** Correlation between the pairs (paired only). */
  pairing?: { r: number; p: number; nPairs: number };
}

export function tTest(
  aRaw: ReadonlyArray<number | null>,
  bRaw: ReadonlyArray<number | null>,
  kind: TTestKind = 'unpaired',
  confidence = 0.95,
): TTestResult {
  if (kind === 'paired') return pairedTTest(aRaw, bRaw, confidence);
  const a = clean(aRaw);
  const b = clean(bRaw);
  if (a.length < 2 || b.length < 2) throw new Error('Each data set needs at least two values.');
  const nA = a.length;
  const nB = b.length;
  const mA = mean(a);
  const mB = mean(b);
  const vA = variance(a);
  const vB = variance(b);
  let df: number;
  let se: number;
  if (kind === 'unpaired') {
    df = nA + nB - 2;
    const pooled = (ss(a, mA) + ss(b, mB)) / df;
    se = Math.sqrt(pooled * (1 / nA + 1 / nB));
  } else {
    const ea = vA / nA;
    const eb = vB / nB;
    se = Math.sqrt(ea + eb);
    df = ((ea + eb) * (ea + eb)) / ((ea * ea) / (nA - 1) + (eb * eb) / (nB - 1));
  }
  const diff = mB - mA;
  const t = diff / se;
  const p = tTwoTailed(t, df);
  const tc = qt(1 - (1 - confidence) / 2, df);
  // Variance-ratio F test: larger variance on top, two-tailed.
  const aBigger = vA >= vB;
  const F = aBigger ? vA / vB : vB / vA;
  const dfn = aBigger ? nA - 1 : nB - 1;
  const dfd = aBigger ? nB - 1 : nA - 1;
  return {
    kind,
    t,
    df,
    p,
    meanA: mA,
    meanB: mB,
    nA,
    nB,
    diff,
    diffSE: se,
    ciLow: diff - tc * se,
    ciHigh: diff + tc * se,
    rSquared: (t * t) / (t * t + df),
    fTest: { F, dfn, dfd, p: Math.min(1, 2 * fUpper(F, dfn, dfd)) },
  };
}

function pairedTTest(aRaw: ReadonlyArray<number | null>, bRaw: ReadonlyArray<number | null>, confidence: number): TTestResult {
  const a: number[] = [];
  const b: number[] = [];
  const len = Math.max(aRaw.length, bRaw.length);
  for (let i = 0; i < len; i++) {
    const x = aRaw[i];
    const y = bRaw[i];
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      a.push(x);
      b.push(y);
    }
  }
  const n = a.length;
  if (n < 2) throw new Error('A paired test needs at least two complete pairs.');
  const d = a.map((x, i) => b[i] - x);
  const md = mean(d);
  const sdd = Math.sqrt(ss(d, md) / (n - 1));
  const se = sdd / Math.sqrt(n);
  const df = n - 1;
  const t = md / se;
  const tc = qt(1 - (1 - confidence) / 2, df);
  // Pearson correlation between the pairs.
  const mA = mean(a);
  const mB = mean(b);
  let sxy = 0;
  for (let i = 0; i < n; i++) sxy += (a[i] - mA) * (b[i] - mB);
  const r = sxy / Math.sqrt(ss(a, mA) * ss(b, mB));
  const tr = (r * Math.sqrt(n - 2)) / Math.sqrt(1 - r * r);
  // One-tailed P for "was pairing effective?" (a positive correlation).
  const pr = n > 2 ? (r > 0 ? 0.5 * tTwoTailed(tr, n - 2) : 1 - 0.5 * tTwoTailed(tr, n - 2)) : NaN;
  return {
    kind: 'paired',
    t,
    df,
    p: tTwoTailed(t, df),
    meanA: mA,
    meanB: mB,
    nA: n,
    nB: n,
    diff: md,
    diffSE: se,
    ciLow: md - tc * se,
    ciHigh: md + tc * se,
    rSquared: (t * t) / (t * t + df),
    pairing: { r, p: pr, nPairs: n },
  };
}
