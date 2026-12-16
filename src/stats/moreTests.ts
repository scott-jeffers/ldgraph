/**
 * One-sample tests, one-way ANOVA without equal variances, and frequency distributions.
 */
import { clean, mean, median, variance } from "./descriptive";
import { fUpper, qt, tTwoTailed } from "./distributions";
import { wilcoxon, type WilcoxonResult } from "./nonparametric";

export interface OneSampleT {
  n: number;
  mean: number;
  sd: number;
  sem: number;
  hypothetical: number;
  /** Mean minus the hypothetical value. */
  discrepancy: number;
  ciLow: number;
  ciHigh: number;
  t: number;
  df: number;
  p: number;
  /** Cohen's d: discrepancy / SD. */
  effectSize: number;
}

/** Student's one-sample t test of H0: mean = mu, two-tailed. */
export function oneSampleT(
  raw: ReadonlyArray<number | null>,
  mu: number,
  confidence = 0.95,
): OneSampleT {
  const x = clean(raw);
  const n = x.length;
  if (n < 2) throw new Error("A one-sample t test needs at least two values.");
  const m = mean(x);
  const sd = Math.sqrt(variance(x));
  const sem = sd / Math.sqrt(n);
  const df = n - 1;
  const d = m - mu;
  const t = d / sem;
  const crit = qt(1 - (1 - confidence) / 2, df);
  return {
    n,
    mean: m,
    sd,
    sem,
    hypothetical: mu,
    discrepancy: d,
    ciLow: d - crit * sem,
    ciHigh: d + crit * sem,
    t,
    df,
    p: sem > 0 ? tTwoTailed(t, df) : d === 0 ? 1 : 0,
    effectSize: d / sd,
  };
}

export interface OneSampleWilcoxon extends WilcoxonResult {
  n: number;
  median: number;
  hypothetical: number;
}

/**
 * Wilcoxon signed-rank test of H0: median = mu. Values equal to mu are left out (Wilcoxon's
 * original handling), exact P below 51 values without ties, normal approximation otherwise.
 */
export function oneSampleWilcoxon(
  raw: ReadonlyArray<number | null>,
  mu: number,
): OneSampleWilcoxon {
  const x = clean(raw);
  if (x.length < 1)
    throw new Error("The Wilcoxon signed-rank test needs at least one value.");
  const r = wilcoxon(
    x.map(() => mu),
    x,
  );
  return { ...r, n: x.length, median: median(x), hypothetical: mu };
}

export interface UnequalVarAnova {
  F: number;
  dfn: number;
  dfd: number;
  p: number;
}

function groupStats(groups: number[][]) {
  return groups.map((g) => ({ n: g.length, mean: mean(g), v: variance(g) }));
}

/** Welch's (1951) one-way ANOVA, which does not assume equal variances. */
export function welchAnova(
  rawGroups: ReadonlyArray<ReadonlyArray<number | null>>,
): UnequalVarAnova {
  const groups = rawGroups.map((g) => clean(g));
  if (groups.some((g) => g.length < 2))
    throw new Error(
      "Welch's ANOVA needs at least two values in every data set.",
    );
  const s = groupStats(groups);
  const k = s.length;
  const w = s.map((g) => g.n / g.v);
  const W = w.reduce((a, b) => a + b, 0);
  const mw = s.reduce((a, g, i) => a + w[i] * g.mean, 0) / W;
  const A = s.reduce((a, g, i) => a + w[i] * (g.mean - mw) ** 2, 0) / (k - 1);
  const lam = s.reduce((a, g, i) => a + (1 - w[i] / W) ** 2 / (g.n - 1), 0);
  const B = 1 + ((2 * (k - 2)) / (k * k - 1)) * lam;
  const F = A / B;
  const dfd = (k * k - 1) / (3 * lam);
  return { F, dfn: k - 1, dfd, p: fUpper(F, k - 1, dfd) };
}

/** Brown and Forsythe's (1974) F* test of equal means, with Satterthwaite denominator df. */
export function brownForsytheAnova(
  rawGroups: ReadonlyArray<ReadonlyArray<number | null>>,
): UnequalVarAnova {
  const groups = rawGroups.map((g) => clean(g));
  if (groups.some((g) => g.length < 2))
    throw new Error(
      "The Brown-Forsythe ANOVA needs at least two values in every data set.",
    );
  const s = groupStats(groups);
  const N = s.reduce((a, g) => a + g.n, 0);
  const grand = groups.flat().reduce((a, b) => a + b, 0) / N;
  const num = s.reduce((a, g) => a + g.n * (g.mean - grand) ** 2, 0);
  const den = s.reduce((a, g) => a + (1 - g.n / N) * g.v, 0);
  const F = num / den;
  const c = s.map((g) => ((1 - g.n / N) * g.v) / den);
  const dfd = 1 / c.reduce((a, ci, i) => a + (ci * ci) / (s[i].n - 1), 0);
  return { F, dfn: s.length - 1, dfd, p: fUpper(F, s.length - 1, dfd) };
}

/** Welch standard error and Welch-Satterthwaite df for the difference of two means. */
export function welchPair(
  a: number[],
  b: number[],
): { diff: number; se: number; df: number } {
  const va = variance(a) / a.length;
  const vb = variance(b) / b.length;
  const se = Math.sqrt(va + vb);
  const df =
    (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  return { diff: mean(a) - mean(b), se, df };
}

// ------------------------------------------------------------------ Frequency distribution

export interface Bins {
  /** Bin edges: bin i holds values in [edges[i], edges[i+1]); the last bin also holds its upper edge. */
  edges: number[];
  width: number;
}

/** A tidy bin width near the Freedman-Diaconis width (2·IQR·n^(−1/3)), rounded to 1, 2, 2.5 or 5 × 10^k. */
export function autoBins(
  values: number[],
  width?: number,
  start?: number,
): Bins {
  const x = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!x.length) return { edges: [0, 1], width: 1 };
  const lo = x[0];
  const hi = x[x.length - 1];
  let w = width && width > 0 ? width : 0;
  if (!w) {
    const q = (p: number) => {
      const h = (x.length - 1) * p;
      const i = Math.floor(h);
      return x[i] + (h - i) * ((x[i + 1] ?? x[i]) - x[i]);
    };
    const iqr = q(0.75) - q(0.25);
    let raw =
      iqr > 0
        ? (2 * iqr) / Math.cbrt(x.length)
        : (hi - lo) / Math.max(1, Math.ceil(Math.log2(x.length) + 1));
    if (!(raw > 0)) raw = Math.abs(lo) > 0 ? Math.abs(lo) / 10 : 1;
    const p10 = 10 ** Math.floor(Math.log10(raw));
    w =
      [1, 2, 2.5, 5, 10].map((m) => m * p10).find((c) => c >= raw * 0.75) ??
      10 * p10;
    // Never more than 60 bins.
    while ((hi - lo) / w > 60) w *= 2;
  }
  const s0 =
    start !== undefined && Number.isFinite(start) && start <= lo
      ? start
      : Math.floor(lo / w) * w;
  const edges = [s0];
  while (edges[edges.length - 1] <= hi && edges.length < 2000)
    edges.push(+(s0 + edges.length * w).toPrecision(12));
  if (edges.length < 2) edges.push(s0 + w);
  return { edges, width: w };
}

export function binCounts(
  values: ReadonlyArray<number | null>,
  edges: number[],
): number[] {
  const out = new Array(edges.length - 1).fill(0);
  for (const v of clean(values)) {
    let i = Math.floor((v - edges[0]) / (edges[1] - edges[0]));
    // Guard against rounding at an edge.
    while (i > 0 && v < edges[i]) i--;
    while (i < out.length - 1 && v >= edges[i + 1]) i++;
    if (i >= 0 && i < out.length) out[i]++;
  }
  return out;
}
