/**
 * Standardized effect sizes for t tests and ANOVA.
 *
 * - Noncentral t distribution: Lenth (1989), Algorithm AS 243, Applied Statistics 38:185-189.
 * - Confidence intervals for Cohen's d by inverting the noncentral t (Steiger & Fouladi 1997;
 *   Cumming & Finch 2001). Hedges' g uses the exact small-sample factor J (Hedges 1981).
 * - Welch: d with the averaged variance and Bonett's (2008) normal-approximation CI.
 * - Omega squared (Hays 1963; Olejnik & Algina 2003), Cohen's f (Cohen 1988),
 *   generalized eta squared for repeated measures (Olejnik & Algina 2003; Bakeman 2005).
 * - Rank-biserial correlation for Mann-Whitney and Wilcoxon (Kerby 2014).
 */
import { ibeta, lgamma, pnorm, qnorm } from './distributions';

/** Lower-tail CDF of the noncentral t distribution (AS 243). */
export function pnct(t: number, df: number, ncp: number): number {
  if (ncp === 0) return 1 - 0.5 * (1 - Math.sign(t) * (1 - ibeta(df / (df + t * t), df / 2, 0.5)));
  const neg = t < 0;
  const tt = neg ? -t : t;
  const del = neg ? -ncp : ncp;
  const x = (tt * tt) / (tt * tt + df);
  let tnc = 0;
  if (x > 0) {
    const lambda = del * del;
    let p = 0.5 * Math.exp(-0.5 * lambda);
    let q = Math.sqrt(2 / Math.PI) * p * del;
    let s = 0.5 - p;
    if (s < 1e-7) s = -0.5 * Math.expm1(-0.5 * lambda);
    let a = 0.5;
    const b = 0.5 * df;
    const rxb = Math.pow(1 - x, b);
    const albeta = 0.5 * Math.log(Math.PI) + lgamma(b) - lgamma(0.5 + b);
    let xodd = ibeta(x, a, b);
    let godd = 2 * rxb * Math.exp(a * Math.log(x) - albeta);
    const bx = b * x;
    let xeven = bx < 1e-12 ? bx : 1 - rxb;
    let geven = bx * rxb;
    tnc = p * xodd + q * xeven;
    for (let it = 1; it <= 2000; it++) {
      a += 1;
      xodd -= godd;
      xeven -= geven;
      godd *= (x * (a + b - 1)) / a;
      geven *= (x * (a + b - 0.5)) / (a + 0.5);
      p *= lambda / (2 * it);
      q *= lambda / (2 * it + 1);
      tnc += p * xodd + q * xeven;
      s -= p;
      if (s <= 0 || Math.abs(2 * s * (xodd - godd)) < 1e-14) break;
    }
  }
  tnc += pnorm(-del);
  const r = neg ? 1 - tnc : tnc;
  return Math.min(1, Math.max(0, r));
}

/** Noncentrality parameter whose noncentral t has lower-tail probability `prob` at t (decreasing in ncp). */
function ncpFor(t: number, df: number, prob: number): number {
  let lo = t - 1;
  let hi = t + 1;
  while (pnct(t, df, lo) < prob) lo -= Math.max(1, Math.abs(lo));
  while (pnct(t, df, hi) > prob) hi += Math.max(1, Math.abs(hi));
  for (let i = 0; i < 200 && hi - lo > 1e-12 * (1 + Math.abs(lo)); i++) {
    const mid = (lo + hi) / 2;
    if (pnct(t, df, mid) > prob) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Confidence interval for the noncentrality parameter given an observed t. */
export function ncpCI(t: number, df: number, confidence = 0.95): [number, number] {
  const a = (1 - confidence) / 2;
  return [ncpFor(t, df, 1 - a), ncpFor(t, df, a)];
}

/** Hedges' exact bias-correction factor J(df). */
export function hedgesJ(df: number): number {
  return Math.exp(lgamma(df / 2) - 0.5 * Math.log(df / 2) - lgamma((df - 1) / 2));
}

export interface DEffect {
  /** Name of the standardized difference, e.g. "Cohen's d". */
  name: string;
  d: number;
  dCI: [number, number];
  g: number;
  gCI: [number, number];
}

/** Cohen's d (pooled SD) and Hedges' g for two independent groups; difference is B minus A. */
export function cohenDUnpaired(t: number, nA: number, nB: number, confidence = 0.95): DEffect {
  const df = nA + nB - 2;
  const k = Math.sqrt(1 / nA + 1 / nB);
  const [lo, hi] = ncpCI(t, df, confidence);
  const J = hedgesJ(df);
  const d = t * k;
  return { name: "Cohen's d", d, dCI: [lo * k, hi * k], g: d * J, gCI: [lo * k * J, hi * k * J] };
}

/** Cohen's d_z (mean difference over SD of differences) for paired data. */
export function cohenDPaired(t: number, n: number, confidence = 0.95): DEffect {
  const df = n - 1;
  const k = 1 / Math.sqrt(n);
  const [lo, hi] = ncpCI(t, df, confidence);
  const J = hedgesJ(df);
  const d = t * k;
  return { name: "Cohen's dz", d, dCI: [lo * k, hi * k], g: d * J, gCI: [lo * k * J, hi * k * J] };
}

/** Welch: d with the average of the two variances, CI after Bonett (2008). */
export function cohenDWelch(diff: number, vA: number, vB: number, nA: number, nB: number, confidence = 0.95): DEffect {
  const s2 = (vA + vB) / 2;
  const d = diff / Math.sqrt(s2);
  const dfA = nA - 1;
  const dfB = nB - 1;
  const v = (d * d * (vA * vA / dfA + vB * vB / dfB)) / (8 * s2 * s2) + (vA / dfA + vB / dfB) / s2;
  const z = qnorm(1 - (1 - confidence) / 2);
  const J = hedgesJ(nA + nB - 2);
  const ci: [number, number] = [d - z * Math.sqrt(v), d + z * Math.sqrt(v)];
  return { name: "Cohen's d (average variance)", d, dCI: ci, g: d * J, gCI: [ci[0] * J, ci[1] * J] };
}

/** One-way ANOVA effect sizes from the sums of squares. */
export function anovaEffects(ssb: number, dfb: number, ssw: number, dfw: number) {
  const sst = ssb + ssw;
  const msw = ssw / dfw;
  const eta2 = ssb / sst;
  return { eta2, omega2: (ssb - dfb * msw) / (sst + msw), f: Math.sqrt(eta2 / (1 - eta2)) };
}

/** Partial eta and omega squared for one term of a factorial ANOVA (N = total observations). */
export function partialEffects(ss: number, df: number, ssErr: number, dfErr: number, N: number) {
  const mse = ssErr / dfErr;
  return { eta2: ss / (ss + ssErr), omega2: (ss - df * mse) / (ss + (N - df) * mse) };
}

/** Repeated-measures one-way: partial and generalized eta squared. */
export function rmEffects(ssTreat: number, ssSubj: number, ssErr: number) {
  return { partialEta2: ssTreat / (ssTreat + ssErr), generalizedEta2: ssTreat / (ssTreat + ssSubj + ssErr) };
}

/** Rank-biserial correlation from Mann-Whitney U of group A (r > 0 when B tends to be larger). */
export function rankBiserialU(uA: number, nA: number, nB: number): number {
  return 1 - (2 * uA) / (nA * nB);
}

/** Matched-pairs rank-biserial correlation from the positive and negative rank sums. */
export function rankBiserialW(wPlus: number, wMinus: number): number {
  return (wPlus - wMinus) / (wPlus + wMinus);
}

