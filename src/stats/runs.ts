/**
 * Runs test (Wald & Wolfowitz 1940) on the signs of residuals, in order of X: too few runs
 * means the curve or line systematically misses the data. The P value is the exact
 * one-tailed probability of this many runs or fewer (Swed & Eisenhart 1943).
 */
import { lgamma } from './distributions';

const lchoose = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

/** P(R = r) for n1 values of one sign and n2 of the other in random order. */
function runsProb(r: number, n1: number, n2: number): number {
  const total = lchoose(n1 + n2, n1);
  if (r < 2) return 0;
  if (r % 2 === 0) {
    const k = r / 2;
    if (k - 1 > n1 - 1 || k - 1 > n2 - 1) return 0;
    return 2 * Math.exp(lchoose(n1 - 1, k - 1) + lchoose(n2 - 1, k - 1) - total);
  }
  const k = (r - 1) / 2;
  let p = 0;
  if (k <= n1 - 1 && k - 1 <= n2 - 1 && k - 1 >= 0) p += Math.exp(lchoose(n1 - 1, k) + lchoose(n2 - 1, k - 1) - total);
  if (k - 1 <= n1 - 1 && k <= n2 - 1 && k - 1 >= 0) p += Math.exp(lchoose(n1 - 1, k - 1) + lchoose(n2 - 1, k) - total);
  return p;
}

export interface RunsResult {
  runs: number;
  above: number;
  below: number;
  /** Exact P of this many runs or fewer. */
  p: number;
}

/** Residuals in X order; zeros are skipped. */
export function runsTest(residuals: readonly number[]): RunsResult | null {
  const s = residuals.filter((r) => r !== 0).map((r) => r > 0);
  const above = s.filter(Boolean).length;
  const below = s.length - above;
  if (!above || !below) return null;
  let runs = 1;
  for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1]) runs++;
  let p = 0;
  for (let r = 2; r <= runs; r++) p += runsProb(r, above, below);
  return { runs, above, below, p: Math.min(1, p) };
}
