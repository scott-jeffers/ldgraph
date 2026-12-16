/**
 * Normality tests, the four Prism offers: Shapiro-Wilk, D'Agostino-Pearson omnibus,
 * Anderson-Darling and Kolmogorov-Smirnov (Lilliefors, with the Dallal-Wilkinson P value).
 * Shapiro-Wilk follows Royston (1995) algorithm AS R94, as SciPy and R do.
 */
import { clean, mean } from './descriptive';
import { chiSqUpper, pnorm, qnorm } from './distributions';

const poly = (c: readonly number[], x: number) => c.reduce((s, v, i) => s + v * x ** i, 0);

export interface NormalityTest {
  stat: number;
  p: number;
  /** True when the P value is only known to be above this bound (Kolmogorov-Smirnov above 0.10). */
  pAbove?: number;
}

export function shapiroWilk(raw: ReadonlyArray<number | null>): NormalityTest {
  const x = clean(raw).sort((a, b) => a - b);
  const n = x.length;
  if (n < 3) throw new Error('Shapiro-Wilk needs at least three values.');
  if (n > 5000) throw new Error('Shapiro-Wilk is limited to 5000 values.');
  const range = x[n - 1] - x[0];
  if (range === 0) throw new Error('All values are identical.');
  const a = new Array<number>(n).fill(0);
  if (n === 3) {
    a[0] = -Math.SQRT1_2;
    a[2] = Math.SQRT1_2;
  } else {
    const m = Array.from({ length: n }, (_, i) => qnorm((i + 1 - 0.375) / (n + 0.25)));
    const summ2 = m.reduce((s, v) => s + v * v, 0);
    const ssumm2 = Math.sqrt(summ2);
    const rsn = 1 / Math.sqrt(n);
    const an = m[n - 1] / ssumm2 + poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], rsn);
    let fac: number;
    let first: number;
    if (n > 5) {
      const an1 = m[n - 2] / ssumm2 + poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], rsn);
      fac = Math.sqrt((summ2 - 2 * m[n - 1] ** 2 - 2 * m[n - 2] ** 2) / (1 - 2 * an * an - 2 * an1 * an1));
      a[n - 2] = an1;
      a[1] = -an1;
      first = 2;
    } else {
      fac = Math.sqrt((summ2 - 2 * m[n - 1] ** 2) / (1 - 2 * an * an));
      first = 1;
    }
    a[n - 1] = an;
    a[0] = -an;
    for (let i = first; i < n - first; i++) a[i] = m[i] / fac;
  }
  const mu = mean(x);
  const ssq = x.reduce((s, v) => s + (v - mu) ** 2, 0);
  const num = a.reduce((s, ai, i) => s + ai * x[i], 0);
  let W = (num * num) / ssq;
  if (W > 1) W = 1;
  let p: number;
  if (n === 3) {
    p = Math.max(0, (6 / Math.PI) * (Math.asin(Math.sqrt(W)) - Math.asin(Math.sqrt(0.75))));
  } else if (n <= 11) {
    const gamma = poly([-2.273, 0.459], n);
    const w1 = Math.log(1 - W);
    if (w1 >= gamma) p = 1e-99;
    else {
      const y = -Math.log(gamma - w1);
      const mm = poly([0.544, -0.39978, 0.025054, -6.714e-4], n);
      const s = Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n));
      p = 1 - pnorm((y - mm) / s);
    }
  } else {
    const xx = Math.log(n);
    const y = Math.log(1 - W);
    const mm = poly([-1.5861, -0.31082, -0.083751, 0.0038915], xx);
    const s = Math.exp(poly([-0.4803, -0.082676, 0.0030302], xx));
    p = 1 - pnorm((y - mm) / s);
  }
  return { stat: W, p };
}

function moments(x: number[]) {
  const n = x.length;
  const mu = mean(x);
  let m2 = 0, m3 = 0, m4 = 0;
  for (const v of x) {
    const d = v - mu;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  return { m2: m2 / n, m3: m3 / n, m4: m4 / n };
}

/** D'Agostino-Pearson omnibus K2 (skewness and kurtosis tests combined). Needs at least 8 values. */
export function dagostinoPearson(raw: ReadonlyArray<number | null>): NormalityTest & { skewness: number; kurtosis: number } {
  const x = clean(raw);
  const n = x.length;
  if (n < 8) throw new Error("D'Agostino-Pearson needs at least eight values.");
  const { m2, m3, m4 } = moments(x);
  if (m2 === 0) throw new Error('All values are identical.');
  const b1 = m3 / m2 ** 1.5;
  const b2 = m4 / (m2 * m2);
  // Skewness test
  let y = b1 * Math.sqrt(((n + 1) * (n + 3)) / (6 * (n - 2)));
  const beta2 = (3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3)) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
  const W2 = -1 + Math.sqrt(2 * (beta2 - 1));
  const delta = 1 / Math.sqrt(0.5 * Math.log(W2));
  const alpha = Math.sqrt(2 / (W2 - 1));
  if (y === 0) y = 1;
  const Zs = delta * Math.log(y / alpha + Math.sqrt((y / alpha) ** 2 + 1));
  // Kurtosis test
  const E = (3 * (n - 1)) / (n + 1);
  const varb2 = (24 * n * (n - 2) * (n - 3)) / ((n + 1) ** 2 * (n + 3) * (n + 5));
  const xk = (b2 - E) / Math.sqrt(varb2);
  const sb1 = ((6 * (n * n - 5 * n + 2)) / ((n + 7) * (n + 9))) * Math.sqrt((6 * (n + 3) * (n + 5)) / (n * (n - 2) * (n - 3)));
  const A = 6 + (8 / sb1) * (2 / sb1 + Math.sqrt(1 + 4 / (sb1 * sb1)));
  const term1 = 1 - 2 / (9 * A);
  const denom = 1 + xk * Math.sqrt(2 / (A - 4));
  const term2 = Math.sign(denom) * Math.cbrt((1 - 2 / A) / Math.abs(denom));
  const Zk = (term1 - term2) / Math.sqrt(2 / (9 * A));
  const K2 = Zs * Zs + Zk * Zk;
  // Sample skewness and excess kurtosis as Prism reports them (bias-corrected).
  const G1 = (Math.sqrt(n * (n - 1)) / (n - 2)) * b1;
  const G2 = ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * (b2 - 3) + 6);
  return { stat: K2, p: chiSqUpper(K2, 2), skewness: G1, kurtosis: G2 };
}

/** Anderson-Darling test for normality with estimated mean and SD (Stephens' adjustment, D'Agostino & Stephens P value). */
export function andersonDarling(raw: ReadonlyArray<number | null>): NormalityTest {
  const x = clean(raw).sort((a, b) => a - b);
  const n = x.length;
  if (n < 8) throw new Error('Anderson-Darling needs at least eight values.');
  const mu = mean(x);
  const s = Math.sqrt(x.reduce((acc, v) => acc + (v - mu) ** 2, 0) / (n - 1));
  if (s === 0) throw new Error('All values are identical.');
  const z = x.map((v) => (v - mu) / s);
  let h = 0;
  for (let i = 0; i < n; i++) h += (2 * i + 1) * (Math.log(pnorm(z[i])) + Math.log(pnorm(-z[n - 1 - i])));
  const A = -n - h / n;
  const AA = (1 + 0.75 / n + 2.25 / (n * n)) * A;
  let p: number;
  if (AA < 0.2) p = 1 - Math.exp(-13.436 + 101.14 * AA - 223.73 * AA * AA);
  else if (AA < 0.34) p = 1 - Math.exp(-8.318 + 42.796 * AA - 59.938 * AA * AA);
  else if (AA < 0.6) p = Math.exp(0.9177 - 4.279 * AA - 1.38 * AA * AA);
  else if (AA < 10) p = Math.exp(1.2937 - 5.709 * AA + 0.0186 * AA * AA);
  else p = 3.7e-24;
  return { stat: A, p };
}

/** Kolmogorov-Smirnov test with estimated mean and SD (Lilliefors). P from Dallal and Wilkinson; above 0.10 it is reported as > 0.10. */
export function kolmogorovSmirnov(raw: ReadonlyArray<number | null>): NormalityTest {
  const x = clean(raw).sort((a, b) => a - b);
  const n = x.length;
  if (n < 5) throw new Error('Kolmogorov-Smirnov needs at least five values.');
  const mu = mean(x);
  const s = Math.sqrt(x.reduce((acc, v) => acc + (v - mu) ** 2, 0) / (n - 1));
  if (s === 0) throw new Error('All values are identical.');
  let D = 0;
  x.forEach((v, i) => {
    const F = pnorm((v - mu) / s);
    D = Math.max(D, (i + 1) / n - F, F - i / n);
  });
  let Kd = D;
  let nd = n;
  if (n > 100) {
    Kd = D * (n / 100) ** 0.49;
    nd = 100;
  }
  const p = Math.exp(-7.01256 * Kd * Kd * (nd + 2.78019) + 2.99587 * Kd * Math.sqrt(nd + 2.78019) - 0.122119 + 0.974598 / Math.sqrt(nd) + 1.67997 / nd);
  return p > 0.1 ? { stat: D, p: NaN, pAbove: 0.1 } : { stat: D, p };
}
