/**
 * Nested t test and nested one-way ANOVA: a linear mixed model with group as a fixed
 * effect and subject (subcolumn) as a random intercept, fitted by REML. As in Prism,
 * the degrees of freedom come from the number of subjects, not the number of values.
 * Checked against statsmodels MixedLM.
 */
import { fUpper, qt, tTwoTailed } from './distributions';
import { invert } from './linalg';

export interface NestedSubject {
  group: number;
  values: number[];
}

export interface NestedResult {
  groups: number;
  subjects: number;
  values: number;
  /** Group means estimated by the model (intercept + effect). */
  groupMeans: number[];
  /** Differences from group 0 with their SEs. */
  diffs: { group: number; diff: number; se: number; t: number; p: number; ciLow: number; ciHigh: number }[];
  F: number;
  dfn: number;
  dfd: number;
  p: number;
  sigmaSubject2: number;
  sigmaResidual2: number;
  /** Share of the variance between subjects (intraclass correlation). */
  icc: number;
}

function fitAt(gamma: number, subjects: NestedSubject[], k: number) {
  // X: intercept + indicators for groups 1..k-1. V_s = I + gamma J (per subject).
  const p = k;
  const XtVX = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const XtVy = new Array<number>(p).fill(0);
  let logDetV = 0;
  let N = 0;
  for (const s of subjects) {
    const n = s.values.length;
    N += n;
    const c = gamma / (1 + n * gamma);
    logDetV += Math.log(1 + n * gamma);
    const x = new Array<number>(p).fill(0);
    x[0] = 1;
    if (s.group > 0) x[s.group] = 1;
    // Every row of the subject has the same x, so X'V^-1X = x x' (n − c n²) and X'V^-1y = x (Σy − c n Σy).
    const sumY = s.values.reduce((a, b) => a + b, 0);
    const w = n - c * n * n;
    const wy = sumY - c * n * sumY;
    for (let a = 0; a < p; a++) {
      XtVy[a] += x[a] * wy;
      for (let b = 0; b < p; b++) XtVX[a][b] += x[a] * x[b] * w;
    }
  }
  const inv = invert(XtVX);
  if (!inv) throw new Error('Each group needs at least one subject with values.');
  const beta = inv.map((r) => r.reduce((s, v, j) => s + v * XtVy[j], 0));
  // r' V^-1 r
  let q = 0;
  for (const s of subjects) {
    const n = s.values.length;
    const c = gamma / (1 + n * gamma);
    const fit = beta[0] + (s.group > 0 ? beta[s.group] : 0);
    const r = s.values.map((v) => v - fit);
    const sr = r.reduce((a, b) => a + b, 0);
    q += r.reduce((a, b) => a + b * b, 0) - c * sr * sr;
  }
  const sigma2 = q / (N - p);
  // log|X'V^-1X| via the determinant of its inverse
  let logDetXVX = 0;
  {
    const M = XtVX.map((r) => [...r]);
    for (let col = 0; col < p; col++) {
      let piv = col;
      for (let r = col + 1; r < p; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      [M[col], M[piv]] = [M[piv], M[col]];
      logDetXVX += Math.log(Math.abs(M[col][col]));
      for (let r = col + 1; r < p; r++) {
        const f = M[r][col] / M[col][col];
        for (let kk = col; kk < p; kk++) M[r][kk] -= f * M[col][kk];
      }
    }
  }
  const ll = -0.5 * ((N - p) * Math.log(sigma2) + logDetV + logDetXVX);
  return { ll, beta, inv, sigma2, N };
}

export function nestedAnova(subjects: NestedSubject[], confidence = 0.95): NestedResult {
  const subs = subjects.filter((s) => s.values.length > 0);
  const k = Math.max(...subs.map((s) => s.group)) + 1;
  if (k < 2) throw new Error('A nested comparison needs at least two groups.');
  if (subs.length <= k) throw new Error('Each group needs at least two subjects (subcolumns) with values.');
  // Maximize the REML likelihood over gamma = σ²subject / σ²residual (golden section on log gamma, plus gamma = 0).
  const f = (lg: number) => fitAt(Math.exp(lg), subs, k).ll;
  let a = -20, b = 12;
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  let fc = f(c), fd = f(d);
  for (let i = 0; i < 200; i++) {
    if (fc > fd) {
      b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c);
    } else {
      a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d);
    }
    if (b - a < 1e-10) break;
  }
  let gamma = Math.exp((a + b) / 2);
  if (fitAt(0, subs, k).ll >= fitAt(gamma, subs, k).ll) gamma = 0;
  const best = fitAt(gamma, subs, k);
  const cov = best.inv.map((r) => r.map((v) => v * best.sigma2));
  const dfd = subs.length - k;
  const tc = qt(1 - (1 - confidence) / 2, dfd);
  const diffs = Array.from({ length: k - 1 }, (_, j) => {
    const diff = best.beta[j + 1];
    const se = Math.sqrt(cov[j + 1][j + 1]);
    const t = diff / se;
    return { group: j + 1, diff, se, t, p: tTwoTailed(t, dfd), ciLow: diff - tc * se, ciHigh: diff + tc * se };
  });
  // Wald F for all group effects.
  const idx = Array.from({ length: k - 1 }, (_, j) => j + 1);
  const sub = invert(idx.map((i) => idx.map((j) => cov[i][j])))!;
  const bv = idx.map((i) => best.beta[i]);
  const W = bv.reduce((s, x, i) => s + x * sub[i].reduce((t, v, j) => t + v * bv[j], 0), 0);
  const F = W / (k - 1);
  return {
    groups: k,
    subjects: subs.length,
    values: best.N,
    groupMeans: Array.from({ length: k }, (_, j) => best.beta[0] + (j > 0 ? best.beta[j] : 0)),
    diffs,
    F,
    dfn: k - 1,
    dfd,
    p: fUpper(F, k - 1, dfd),
    sigmaSubject2: gamma * best.sigma2,
    sigmaResidual2: best.sigma2,
    icc: (gamma * best.sigma2) / (gamma * best.sigma2 + best.sigma2),
  };
}
