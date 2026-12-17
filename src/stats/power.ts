/**
 * Sample size and power for planning an experiment. Every test is two-sided.
 * t tests and one-way ANOVA use the exact noncentral t and F distributions (Cohen J (1988),
 * Statistical Power Analysis for the Behavioral Sciences, 2nd ed.); two proportions the normal
 * approximation with the pooled SD under the null (Fleiss JL, Levin B, Paik MC (2003),
 * Statistical Methods for Rates and Proportions, 3rd ed.); correlation Fisher's z; survival
 * Schoenfeld's formula for the log-rank test (Schoenfeld D (1983), Biometrics 39:499-503).
 * Checked against statsmodels' TTestIndPower, TTestPower, FTestAnovaPower and
 * power_proportions_2indep.
 */
import { ibeta, lgamma, pnorm, qnorm, qt } from './distributions';
import { pnct } from './effectSize';

const qf = (p: number, d1: number, d2: number) => {
  // Upper quantile of the central F, by bisection on the regularized incomplete beta.
  let lo = 0;
  let hi = 1;
  const cdf = (f: number) => ibeta((d1 * f) / (d1 * f + d2), d1 / 2, d2 / 2);
  while (cdf(hi) < p) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) < p) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-13 * hi) break;
  }
  return (lo + hi) / 2;
};

/** CDF of the noncentral F, as a Poisson mixture of beta distributions summed out from its mode. */
export function pncf(f: number, d1: number, d2: number, lambda: number): number {
  if (f <= 0) return 0;
  const x = (d1 * f) / (d1 * f + d2);
  const h = lambda / 2;
  const j0 = Math.floor(h);
  if (h === 0) return ibeta(x, d1 / 2, d2 / 2);
  const w = (j: number) => Math.exp(-h + j * Math.log(h) - lgamma(j + 1));
  let sum = 0;
  for (let j = j0; j < j0 + 100000; j++) {
    const t = w(j) * ibeta(x, d1 / 2 + j, d2 / 2);
    sum += t;
    if (j > j0 + 10 && w(j) < 1e-17) break;
  }
  for (let j = j0 - 1; j >= 0; j--) {
    const wj = w(j);
    sum += wj * ibeta(x, d1 / 2 + j, d2 / 2);
    if (wj < 1e-17) break;
  }
  return Math.min(1, Math.max(0, sum));
}

export type PowerTest = 'ttest' | 'paired' | 'anova' | 'proportions' | 'correlation' | 'logrank';

export interface PowerInput {
  test: PowerTest;
  alpha: number;
  /** t tests: the difference between means (paired: the mean difference). */
  diff?: number;
  /** t tests: SD (paired: SD of the differences); ANOVA: the SD within groups. */
  sd?: number;
  /** One-way ANOVA: the expected group means. */
  means?: number[];
  /** Two proportions: the expected proportions in group 1 and group 2. */
  p1?: number;
  p2?: number;
  /** Correlation: the expected r. */
  r?: number;
  /** Log-rank: the hazard ratio, the share of subjects in group 1, and the chance that a subject has an event during the study. */
  hr?: number;
  share?: number;
  eventProb?: number;
  /** Group 2 size as a multiple of group 1 (t test and proportions). */
  ratio?: number;
}

/**
 * Power for n: subjects in group 1 (t test, proportions), pairs (paired), subjects per group
 * (ANOVA), pairs of values (correlation) or total subjects (log-rank). n may be fractional.
 */
export function power(inp: PowerInput, n: number): number {
  const a = inp.alpha;
  const ratio = inp.ratio ?? 1;
  switch (inp.test) {
    case 'ttest': {
      const n2 = n * ratio;
      const df = n + n2 - 2;
      if (df <= 0) return NaN;
      const ncp = Math.abs(inp.diff!) / (inp.sd! * Math.sqrt(1 / n + 1 / n2));
      const tc = qt(1 - a / 2, df);
      return 1 - pnct(tc, df, ncp) + pnct(-tc, df, ncp);
    }
    case 'paired': {
      const df = n - 1;
      if (df <= 0) return NaN;
      const ncp = (Math.abs(inp.diff!) / inp.sd!) * Math.sqrt(n);
      const tc = qt(1 - a / 2, df);
      return 1 - pnct(tc, df, ncp) + pnct(-tc, df, ncp);
    }
    case 'anova': {
      const k = inp.means!.length;
      const N = n * k;
      const d1 = k - 1;
      const d2 = N - k;
      if (d2 <= 0) return NaN;
      const f = cohensF(inp.means!, inp.sd!);
      const fc = qf(1 - a, d1, d2);
      return 1 - pncf(fc, d1, d2, f * f * N);
    }
    case 'proportions': {
      const p1 = inp.p1!;
      const p2 = inp.p2!;
      const pp = (p1 + ratio * p2) / (1 + ratio);
      const sNull = Math.sqrt(pp * (1 - pp) * (1 + 1 / ratio));
      const sAlt = Math.sqrt(p1 * (1 - p1) + (p2 * (1 - p2)) / ratio);
      const d = Math.abs(p1 - p2);
      const z = qnorm(1 - a / 2);
      return 1 - pnorm(z * (sNull / sAlt) - (d * Math.sqrt(n)) / sAlt) + pnorm(-z * (sNull / sAlt) - (d * Math.sqrt(n)) / sAlt);
    }
    case 'correlation': {
      if (n <= 3) return NaN;
      const zr = Math.abs(Math.atanh(inp.r!)) * Math.sqrt(n - 3);
      const z = qnorm(1 - a / 2);
      return pnorm(zr - z) + pnorm(-zr - z);
    }
    case 'logrank': {
      const p = inp.share ?? 0.5;
      const d = n * inp.eventProb!;
      const zr = Math.abs(Math.log(inp.hr!)) * Math.sqrt(d * p * (1 - p));
      const z = qnorm(1 - a / 2);
      return pnorm(zr - z) + pnorm(-zr - z);
    }
  }
}

/** Cohen's f: the SD of the group means divided by the SD within groups. */
export function cohensF(means: number[], sd: number): number {
  const m = means.reduce((x, y) => x + y, 0) / means.length;
  return Math.sqrt(means.reduce((s, v) => s + (v - m) * (v - m), 0) / means.length) / sd;
}

/** The smallest n (fractional, as statsmodels reports it) that reaches the power. */
export function sampleSize(inp: PowerInput, target: number): number {
  const min = inp.test === 'correlation' ? 3 : inp.test === 'logrank' ? 0 : inp.test === 'ttest' ? 1 / (1 + (inp.ratio ?? 1)) + 1 : 1;
  const f = (n: number) => {
    const p = power(inp, n);
    return Number.isFinite(p) ? p - target : -1;
  };
  let lo = min + 1e-9;
  let hi = Math.max(lo * 2, 4);
  let guard = 0;
  while (f(hi) < 0) {
    hi *= 2;
    if (++guard > 60) throw new Error('No sample size reaches that power: the effect may be zero.');
  }
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-9 * hi) break;
  }
  return (lo + hi) / 2;
}

/**
 * The smallest effect detectable with n at the given power: the difference between means
 * (t tests), the spread of means as Cohen's f (ANOVA), group 1's proportion above or below
 * group 2's (proportions), r (correlation) or the hazard ratio below 1 (log-rank).
 */
export function detectable(inp: PowerInput, n: number, target: number, side: 1 | -1 = 1): number {
  const at = (e: number): PowerInput => {
    switch (inp.test) {
      case 'ttest':
      case 'paired':
        return { ...inp, diff: e };
      case 'anova':
        return { ...inp, means: spreadFor(inp.means!.length, e * inp.sd!) };
      case 'proportions':
        return { ...inp, p1: inp.p2! + side * e };
      case 'correlation':
        return { ...inp, r: e };
      case 'logrank':
        return { ...inp, hr: Math.exp(-e) };
    }
  };
  const max = inp.test === 'ttest' || inp.test === 'paired' ? inp.sd! * 100 : inp.test === 'anova' ? 100 : inp.test === 'proportions' ? (side > 0 ? 1 - inp.p2! : inp.p2!) - 1e-9 : inp.test === 'correlation' ? 1 - 1e-12 : 20;
  let lo = 0;
  let hi = max;
  if (!(power(at(hi), n) >= target)) throw new Error('Even the largest effect does not reach that power with this sample size.');
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (power(at(mid), n) < target) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-10 * Math.max(1, hi)) break;
  }
  const e = (lo + hi) / 2;
  return inp.test === 'logrank' ? Math.exp(-e) : inp.test === 'proportions' ? inp.p2! + side * e : e;
}

/** k means spread evenly (−s … s) whose SD (population form) is f·σ = s·c: used to report a detectable f. */
export function spreadFor(k: number, target: number): number[] {
  const base = Array.from({ length: k }, (_, i) => i - (k - 1) / 2);
  const sd = Math.sqrt(base.reduce((s, v) => s + v * v, 0) / k);
  return base.map((v) => (v / sd) * target);
}
