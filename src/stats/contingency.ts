/** Contingency tables: chi-square, Fisher's exact test (2×2), relative risk and odds ratio. */
import { chiSqUpper, lgamma, qnorm } from './distributions';

export interface ChiSquareResult {
  chi2: number;
  df: number;
  p: number;
  expected: number[][];
  yates: boolean;
}

/** Pearson chi-square test of independence. Yates' continuity correction only for 2×2 when asked. */
export function chiSquare(table: number[][], yates = false): ChiSquareResult {
  const R = table.length;
  const C = table[0].length;
  const rowSum = table.map((r) => r.reduce((a, b) => a + b, 0));
  const colSum = table[0].map((_, j) => table.reduce((a, r) => a + r[j], 0));
  const N = rowSum.reduce((a, b) => a + b, 0);
  if (N === 0) throw new Error('The table has no counts.');
  if (rowSum.some((v) => v === 0) || colSum.some((v) => v === 0)) throw new Error('Every row and column needs at least one count.');
  const expected = table.map((_, i) => table[0].map((_, j) => (rowSum[i] * colSum[j]) / N));
  const useYates = yates && R === 2 && C === 2;
  let chi2 = 0;
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      const d = Math.abs(table[i][j] - expected[i][j]);
      const dd = useYates ? Math.max(0, d - 0.5) : d;
      chi2 += (dd * dd) / expected[i][j];
    }
  const df = (R - 1) * (C - 1);
  return { chi2, df, p: chiSqUpper(chi2, df), expected, yates: useYates };
}

function lchoose(n: number, k: number) {
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
}

/** Fisher's exact test, two-sided: sums the probabilities of every table as or less likely than the observed one. */
export function fisherExact(t: number[][]): number {
  const [[a, b], [c, d]] = t;
  const r1 = a + b;
  const c1 = a + c;
  const N = a + b + c + d;
  const lo = Math.max(0, c1 - (N - r1));
  const hi = Math.min(r1, c1);
  const lp = (x: number) => lchoose(c1, x) + lchoose(N - c1, r1 - x) - lchoose(N, r1);
  const pObs = lp(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    const v = lp(x);
    if (v <= pObs + 1e-7 * Math.abs(pObs) + 1e-12) p += Math.exp(v);
  }
  return Math.min(1, p);
}

export interface RiskResult {
  relativeRisk: number;
  rrCI: [number, number];
  oddsRatio: number;
  orCI: [number, number];
  riskDifference: number;
  rdCI: [number, number];
}

/**
 * For a 2×2 table with groups in rows and outcomes in columns (first column = the outcome of interest).
 * Relative risk CI by the Katz log method; odds ratio CI by Woolf's logit method; risk difference by Wald.
 */
export function riskMeasures(t: number[][], confidence = 0.95): RiskResult {
  const [[a, b], [c, d]] = t;
  const z = qnorm(1 - (1 - confidence) / 2);
  const p1 = a / (a + b);
  const p2 = c / (c + d);
  const rr = p1 / p2;
  const seLogRR = Math.sqrt(1 / a - 1 / (a + b) + 1 / c - 1 / (c + d));
  const or = (a * d) / (b * c);
  const seLogOR = Math.sqrt(1 / a + 1 / b + 1 / c + 1 / d);
  const rd = p1 - p2;
  const seRD = Math.sqrt((p1 * (1 - p1)) / (a + b) + (p2 * (1 - p2)) / (c + d));
  return {
    relativeRisk: rr,
    rrCI: [Math.exp(Math.log(rr) - z * seLogRR), Math.exp(Math.log(rr) + z * seLogRR)],
    oddsRatio: or,
    orCI: [Math.exp(Math.log(or) - z * seLogOR), Math.exp(Math.log(or) + z * seLogOR)],
    riskDifference: rd,
    rdCI: [rd - z * seRD, rd + z * seRD],
  };
}

// ------------------------------------------------------------------ Paired 2×2, trend, diagnostics

/**
 * McNemar's test for a paired 2×2 table (McNemar 1947): only the discordant cells b and c
 * count. Chi-square with the continuity correction, (|b − c| − 1)² / (b + c), and the exact
 * two-sided binomial P on the discordant pairs.
 */
export function mcnemar(t: number[][]): { chi2: number; p: number; exactP: number; b: number; c: number } {
  const b = t[0][1];
  const c = t[1][0];
  const n = b + c;
  if (n === 0) return { chi2: 0, p: 1, exactP: 1, b, c };
  const chi2 = Math.max(0, Math.abs(b - c) - 1) ** 2 / n;
  const k = Math.min(b, c);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += Math.exp(lgamma(n + 1) - lgamma(i + 1) - lgamma(n - i + 1) - n * Math.LN2);
  return { chi2, p: chiSqUpper(chi2, 1), exactP: Math.min(1, 2 * tail), b, c };
}

/**
 * Chi-square test for trend (Cochran 1954; Armitage 1955) for a table with ordered rows
 * (scores 1, 2, 3, …) and two outcome columns: does the fraction in the first column rise
 * or fall steadily across rows? One degree of freedom.
 */
export function trendChi(t: number[][]): { chi2: number; p: number } {
  const k = t.length;
  const s = Array.from({ length: k }, (_, i) => i + 1);
  const r = t.map((row) => row[0]);
  const n = t.map((row) => row[0] + row[1]);
  const N = n.reduce((a, v) => a + v, 0);
  const R = r.reduce((a, v) => a + v, 0);
  const pbar = R / N;
  const sbar = s.reduce((a, v, i) => a + v * n[i], 0) / N;
  const num = s.reduce((a, v, i) => a + (v - sbar) * (r[i] - n[i] * pbar), 0);
  const den = pbar * (1 - pbar) * s.reduce((a, v, i) => a + n[i] * (v - sbar) ** 2, 0);
  const chi2 = den > 0 ? (num * num) / den : 0;
  return { chi2, p: chiSqUpper(chi2, 1) };
}

/**
 * A diagnostic test as a 2×2 table: rows are test positive / test negative, columns are
 * disease present / absent. Proportions get Clopper-Pearson exact CIs.
 */
export function diagnostic(t: number[][], ci: (k: number, n: number) => [number, number]) {
  const [[a, b], [c, d]] = t;
  const prop = (k: number, n: number) => ({ value: n ? k / n : NaN, ci: n ? ci(k, n) : ([NaN, NaN] as [number, number]) });
  const sens = prop(a, a + c);
  const spec = prop(d, b + d);
  return {
    sensitivity: sens,
    specificity: spec,
    ppv: prop(a, a + b),
    npv: prop(d, c + d),
    lrPositive: sens.value / (1 - spec.value),
  };
}

/** Chi-square goodness of fit: observed counts against expected counts (scaled to the same total). */
export function goodnessOfFit(observed: number[], expected: number[]): { chi2: number; df: number; p: number; expected: number[] } {
  const N = observed.reduce((a, v) => a + v, 0);
  const E = expected.reduce((a, v) => a + v, 0);
  const exp = expected.map((e) => (e * N) / E);
  const chi2 = observed.reduce((a, o, i) => a + (o - exp[i]) ** 2 / exp[i], 0);
  const df = observed.length - 1;
  return { chi2, df, p: chiSqUpper(chi2, df), expected: exp };
}
