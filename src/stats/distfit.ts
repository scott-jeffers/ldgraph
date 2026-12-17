/**
 * Fitting a distribution to one sample by maximum likelihood, compared by AICc, and the
 * normal tolerance interval. Checked against scipy.stats (fit with the location held at 0).
 */
import { chiSqUpper, lgamma, pnorm, qnorm } from './distributions';
import { mean } from './descriptive';

export type DistId = 'normal' | 'lognormal' | 'gamma' | 'weibull' | 'exponential';

export interface DistFit {
  id: DistId;
  name: string;
  /** Parameter names and values, as a bench scientist reads them. */
  params: { name: string; value: number }[];
  logLik: number;
  k: number;
  aicc: number;
  /** Fitted mean and SD of the distribution. */
  mean: number;
  sd: number;
}

export const DIST_NAMES: Record<DistId, string> = {
  normal: 'Normal (Gaussian)',
  lognormal: 'Lognormal',
  gamma: 'Gamma',
  weibull: 'Weibull',
  exponential: 'Exponential',
};

/** Digamma ψ(x), by recurrence and the asymptotic series. */
export function digamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r -= 1 / x;
    x += 1;
  }
  const f = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))));
}

/** Trigamma ψ'(x). */
export function trigamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r += 1 / (x * x);
    x += 1;
  }
  const f = 1 / (x * x);
  return r + 1 / x + f / 2 + (f / x) * (1 / 6 - f * (1 / 30 - f * (1 / 42 - f / 30)));
}

function aicc(logLik: number, k: number, n: number) {
  return -2 * logLik + 2 * k + (n - k - 1 > 0 ? (2 * k * (k + 1)) / (n - k - 1) : Infinity);
}

function fitNormal(x: number[]): DistFit {
  const n = x.length;
  const m = mean(x);
  const s2 = x.reduce((a, v) => a + (v - m) * (v - m), 0) / n;
  const ll = -0.5 * n * (Math.log(2 * Math.PI * s2) + 1);
  const sd = Math.sqrt((s2 * n) / (n - 1));
  return { id: 'normal', name: DIST_NAMES.normal, params: [{ name: 'Mean', value: m }, { name: 'SD', value: sd }], logLik: ll, k: 2, aicc: aicc(ll, 2, n), mean: m, sd };
}

function fitLognormal(x: number[]): DistFit {
  const n = x.length;
  const lx = x.map(Math.log);
  const mu = mean(lx);
  const s2 = lx.reduce((a, v) => a + (v - mu) * (v - mu), 0) / n;
  const sigma = Math.sqrt(s2);
  const ll = -0.5 * n * (Math.log(2 * Math.PI * s2) + 1) - lx.reduce((a, b) => a + b, 0);
  return {
    id: 'lognormal',
    name: DIST_NAMES.lognormal,
    params: [
      { name: 'Geometric mean (e^μ)', value: Math.exp(mu) },
      { name: 'Geometric SD factor (e^σ)', value: Math.exp(sigma) },
      { name: 'μ (mean of ln X)', value: mu },
      { name: 'σ (SD of ln X)', value: sigma },
    ],
    logLik: ll,
    k: 2,
    aicc: aicc(ll, 2, n),
    mean: Math.exp(mu + s2 / 2),
    sd: Math.sqrt((Math.exp(s2) - 1) * Math.exp(2 * mu + s2)),
  };
}

function fitGamma(x: number[]): DistFit {
  const n = x.length;
  const m = mean(x);
  const ml = mean(x.map(Math.log));
  const s = Math.log(m) - ml;
  // Minka (2002), Estimating a gamma distribution: start, then Newton on log(a) − ψ(a) = s.
  let a = (3 - s + Math.sqrt((s - 3) * (s - 3) + 24 * s)) / (12 * s);
  for (let i = 0; i < 100; i++) {
    const g = Math.log(a) - digamma(a) - s;
    const d = 1 / a - trigamma(a);
    const next = a - g / d;
    const nn = next > 0 ? next : a / 2;
    if (Math.abs(nn - a) < 1e-14 * a) {
      a = nn;
      break;
    }
    a = nn;
  }
  const scale = m / a;
  const ll = (a - 1) * n * ml - n * m / scale - n * a * Math.log(scale) - n * lgamma(a);
  return {
    id: 'gamma',
    name: DIST_NAMES.gamma,
    params: [{ name: 'Shape (k)', value: a }, { name: 'Scale (θ)', value: scale }],
    logLik: ll,
    k: 2,
    aicc: aicc(ll, 2, n),
    mean: a * scale,
    sd: Math.sqrt(a) * scale,
  };
}

function fitWeibull(x: number[]): DistFit {
  const n = x.length;
  const lx = x.map(Math.log);
  const ml = mean(lx);
  // Profile equation for the shape k: Σ x^k ln x / Σ x^k − 1/k − mean(ln x) = 0, solved by bisection on log k.
  const xmax = Math.max(...x);
  const g = (k: number) => {
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.pow(x[i] / xmax, k);
      s0 += w;
      s1 += w * lx[i];
    }
    return s1 / s0 - 1 / k - ml;
  };
  let lo = 1e-3;
  let hi = 1;
  while (g(hi) < 0 && hi < 1e4) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = Math.sqrt(lo * hi);
    if (g(mid) < 0) lo = mid;
    else hi = mid;
    if (hi / lo - 1 < 1e-15) break;
  }
  const k = Math.sqrt(lo * hi);
  const lam = xmax * Math.pow(x.reduce((a, v) => a + Math.pow(v / xmax, k), 0) / n, 1 / k);
  let ll = n * Math.log(k / lam);
  for (let i = 0; i < n; i++) ll += (k - 1) * Math.log(x[i] / lam) - Math.pow(x[i] / lam, k);
  const g1 = Math.exp(lgamma(1 + 1 / k));
  const g2 = Math.exp(lgamma(1 + 2 / k));
  return {
    id: 'weibull',
    name: DIST_NAMES.weibull,
    params: [{ name: 'Shape (k)', value: k }, { name: 'Scale (λ)', value: lam }],
    logLik: ll,
    k: 2,
    aicc: aicc(ll, 2, n),
    mean: lam * g1,
    sd: lam * Math.sqrt(Math.max(0, g2 - g1 * g1)),
  };
}

function fitExponential(x: number[]): DistFit {
  const n = x.length;
  const m = mean(x);
  const ll = -n * Math.log(m) - n;
  return { id: 'exponential', name: DIST_NAMES.exponential, params: [{ name: 'Mean (1/rate)', value: m }], logLik: ll, k: 1, aicc: aicc(ll, 1, n), mean: m, sd: m };
}

export interface DistFitResult {
  n: number;
  fits: DistFit[];
  /** Ids of distributions left out, such as those that need every value above zero. */
  skipped: DistId[];
  /** AICc weights (Akaike weights), in the order of fits. */
  weights: number[];
  best: DistId;
}

/** Fits every distribution the data allow; the ones for positive values need every value above zero. */
export function fitDistributions(xs: readonly number[]): DistFitResult {
  const x = xs.filter((v) => Number.isFinite(v));
  if (x.length < 3) throw new Error('Fitting a distribution needs at least three values.');
  const fits: DistFit[] = [fitNormal(x)];
  const skipped: DistId[] = [];
  if (x.every((v) => v > 0) && new Set(x).size > 1) fits.push(fitLognormal(x), fitGamma(x), fitWeibull(x), fitExponential(x));
  else skipped.push('lognormal', 'gamma', 'weibull', 'exponential');
  const min = Math.min(...fits.map((f) => f.aicc));
  const rel = fits.map((f) => Math.exp(-(f.aicc - min) / 2));
  const tot = rel.reduce((a, b) => a + b, 0);
  return { n: x.length, fits, skipped, weights: rel.map((r) => r / tot), best: fits.find((f) => f.aicc === min)!.id };
}

/** r with Φ(z + r) − Φ(z − r) = P. */
function halfWidth(z: number, P: number): number {
  let lo = 0;
  let hi = 40;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pnorm(z + mid) - pnorm(z - mid) < P) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-14) break;
  }
  return (lo + hi) / 2;
}

/**
 * Exact two-sided normal tolerance factor k: mean ± k·SD covers at least a proportion P of
 * the population with the given confidence. Odeh RE, Owen DB (1980), Tables for Normal
 * Tolerance Limits, Sampling Plans and Screening (Dekker), by numerical integration over
 * the sampling distribution of the mean.
 */
export function toleranceFactor(n: number, P = 0.95, confidence = 0.95): number {
  if (n < 2) throw new Error('A tolerance interval needs at least two values.');
  const nu = n - 1;
  const upper = 10 / Math.sqrt(n);
  const M = 400;
  const h = upper / M;
  const zs = Array.from({ length: M + 1 }, (_, i) => i * h);
  const rs = zs.map((z) => halfWidth(z, P));
  const dens = zs.map((z) => Math.exp((-n * z * z) / 2));
  const conf = (k: number) => {
    let s = 0;
    for (let i = 0; i <= M; i++) {
      const f = chiSqUpper((nu * rs[i] * rs[i]) / (k * k), nu) * dens[i];
      s += (i === 0 || i === M ? 1 : i % 2 ? 4 : 2) * f;
    }
    return Math.sqrt((2 * n) / Math.PI) * (s * h) / 3;
  };
  let lo = qnorm(0.5 + P / 2) * 0.5;
  let hi = lo * 4;
  while (conf(hi) < confidence && hi < 1e6) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (conf(mid) < confidence) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-10 * hi) break;
  }
  return (lo + hi) / 2;
}

export interface ToleranceResult {
  k: number;
  low: number;
  high: number;
  coverage: number;
  confidence: number;
}

export function normalTolerance(xs: readonly number[], P = 0.95, confidence = 0.95): ToleranceResult {
  const x = xs.filter((v) => Number.isFinite(v));
  const n = x.length;
  const m = mean(x);
  const sd = Math.sqrt(x.reduce((a, v) => a + (v - m) * (v - m), 0) / (n - 1));
  const k = toleranceFactor(n, P, confidence);
  return { k, low: m - k * sd, high: m + k * sd, coverage: P, confidence };
}
