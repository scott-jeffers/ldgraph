/**
 * Reliability growth with the Crow-AMSAA model, a non-homogeneous Poisson process with power-law
 * intensity λβt^(β−1) (Crow 1974, Reliability Analysis for Complex Repairable Systems, in
 * Proschan & Serfling (eds), SIAM; MIL-HDBK-189C, 2011, section 5). Maximum-likelihood estimates
 * for a test that ends at a set time (time truncated) or at the last failure (failure truncated),
 * the unbiased shape, chi-square confidence bounds for β, the test of β = 1 (no growth), and the
 * instantaneous and cumulative MTBF. The Duane plot points are cumulative time over failures.
 */
import { chiSqUpper } from './distributions';
import { qchisq } from './spc';

export interface GrowthResult {
  n: number;
  T: number;
  truncation: 'time' | 'failure';
  beta: number;
  betaUnbiased: number;
  lambda: number;
  betaCI: [number, number];
  /** Test of β = 1 (a constant failure rate, no growth or decay). */
  trend: { chi2: number; df: number; p: number };
  mtbfInstant: number;
  mtbfCumulative: number;
  failureIntensity: number;
  /** Duane plot: cumulative test time and cumulative MTBF at each failure. */
  duane: { t: number; mtbf: number }[];
  /** Expected failures by time t, and the time to reach a target MTBF. */
  expected: (t: number) => number;
  timeToMtbf: (target: number) => number;
}

/** times: cumulative test time at each failure; T: total test time (omit for failure truncated). */
export function crowAmsaa(times: number[], T?: number): GrowthResult {
  const t = [...times].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const n = t.length;
  if (n < 3) throw new Error('Reliability growth needs at least three failure times.');
  if (t[0] <= 0) throw new Error('Failure times must be greater than zero.');
  const failure = T == null;
  const end = T ?? t[n - 1];
  if (end < t[n - 1]) throw new Error('The total test time must not be shorter than the last failure time.');
  const sumLog = t.reduce((s, v) => s + Math.log(end / v), 0);
  const beta = n / sumLog;
  const lambda = n / end ** beta;
  const betaUnbiased = failure ? ((n - 2) / n) * beta : ((n - 1) / n) * beta;
  // 2nβ/β̂ is chi-square with 2n (time truncated) or 2(n − 1) (failure truncated) degrees of freedom.
  const df = failure ? 2 * (n - 1) : 2 * n;
  const betaCI: [number, number] = [(beta * qchisq(0.025, df)) / (2 * n), (beta * qchisq(0.975, df)) / (2 * n)];
  // Under β = 1, 2Σln(T/tᵢ) is chi-square with the same degrees of freedom; two-sided P.
  const chi2 = 2 * sumLog;
  const up = chiSqUpper(chi2, df);
  const p = Math.min(1, 2 * Math.min(up, 1 - up));
  const failureIntensity = lambda * beta * end ** (beta - 1);
  let cum = 0;
  return {
    n,
    T: end,
    truncation: failure ? 'failure' : 'time',
    beta,
    betaUnbiased,
    lambda,
    betaCI,
    trend: { chi2, df, p },
    mtbfInstant: 1 / failureIntensity,
    mtbfCumulative: end / n,
    failureIntensity,
    duane: t.map((v) => ({ t: v, mtbf: v / ++cum })),
    expected: (x: number) => lambda * x ** beta,
    timeToMtbf: (target: number) => (beta < 1 ? (1 / (target * lambda * beta)) ** (1 / (beta - 1)) : NaN),
  };
}
