/**
 * Extra descriptive statistics.
 * - Geometric mean and its CI: mean and t-based CI of the logs, back-transformed (Kirkwood 1979).
 * - Skewness and kurtosis: adjusted Fisher-Pearson G1 and excess kurtosis G2
 *   (Joanes & Gill 1998, "Comparing measures of sample skewness and kurtosis", The Statistician 47:183-189).
 * - CI of the median from binomial order statistics (Conover 1999, Practical Nonparametric Statistics, 3rd ed., §3.2).
 */
import { clean, mean } from './descriptive';
import { qt } from './distributions';

export interface DescriptiveExtra {
  geoMean: number;
  geoSDFactor: number;
  geoCI: [number, number];
  harmonicMean: number;
  skewness: number;
  kurtosis: number;
  medianCI: [number, number];
  /** Actual confidence of the median CI, which is at least the nominal level. */
  medianCIConfidence: number;
}

/** Lower-tail binomial probability P(X ≤ k) for X ~ Bin(n, 1/2). */
function binomHalfCdf(n: number, k: number): number {
  if (k < 0) return 0;
  let logC = 0;
  let s = 0;
  const lp = n * Math.log(0.5);
  for (let i = 0; i <= Math.min(k, n); i++) {
    if (i > 0) logC += Math.log((n - i + 1) / i);
    s += Math.exp(logC + lp);
  }
  return Math.min(1, s);
}

/** Order-statistic CI for the median: the widest-inside [x(k), x(n−k+1)] with coverage ≥ confidence. */
export function medianCI(values: readonly number[], confidence = 0.95): { ci: [number, number]; level: number } {
  const x = [...values].sort((a, b) => a - b);
  const n = x.length;
  const alpha = 1 - confidence;
  // Largest k with P(X ≤ k − 1) ≤ α/2.
  let k = 0;
  while (k + 1 <= Math.floor((n + 1) / 2) && binomHalfCdf(n, k) <= alpha / 2) k++;
  if (k < 1) return { ci: [NaN, NaN], level: NaN };
  return { ci: [x[k - 1], x[n - k]], level: 1 - 2 * binomHalfCdf(n, k - 1) };
}

export function describeExtra(raw: ReadonlyArray<number | null | undefined>, confidence = 0.95): DescriptiveExtra {
  const x = clean(raw);
  const n = x.length;
  const positive = n > 0 && x.every((v) => v > 0);
  let geoMean = NaN, geoSDFactor = NaN, harmonicMean = NaN;
  let geoCI: [number, number] = [NaN, NaN];
  if (positive) {
    const logs = x.map(Math.log);
    const ml = mean(logs);
    geoMean = Math.exp(ml);
    harmonicMean = n / x.reduce((s, v) => s + 1 / v, 0);
    if (n > 1) {
      const sl = Math.sqrt(logs.reduce((s, v) => s + (v - ml) ** 2, 0) / (n - 1));
      geoSDFactor = Math.exp(sl);
      const h = qt(1 - (1 - confidence) / 2, n - 1) * (sl / Math.sqrt(n));
      geoCI = [Math.exp(ml - h), Math.exp(ml + h)];
    }
  }
  let skewness = NaN, kurtosis = NaN;
  if (n > 2) {
    const m = mean(x);
    let m2 = 0, m3 = 0, m4 = 0;
    for (const v of x) {
      const d = v - m;
      m2 += d * d;
      m3 += d * d * d;
      m4 += d * d * d * d;
    }
    m2 /= n;
    m3 /= n;
    m4 /= n;
    if (m2 > 0) {
      const g1 = m3 / m2 ** 1.5;
      skewness = (Math.sqrt(n * (n - 1)) / (n - 2)) * g1;
      if (n > 3) {
        const g2 = m4 / (m2 * m2) - 3;
        kurtosis = ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * g2 + 6);
      }
    }
  }
  const mc = n ? medianCI(x, confidence) : { ci: [NaN, NaN] as [number, number], level: NaN };
  return { geoMean, geoSDFactor, geoCI, harmonicMean, skewness, kurtosis, medianCI: mc.ci, medianCIConfidence: mc.level };
}
