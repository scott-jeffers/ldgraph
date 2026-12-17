/**
 * Partial least squares regression (PLS2, NIPALS; Wold, Sjöström & Eriksson 2001, Chemometr
 * Intell Lab Syst 58:109). X and Y are centered and scaled to unit variance; each component's X
 * weights are the leading singular vector of XᵀY (found by the power iteration), X and Y are
 * deflated on the X scores, and the regression coefficients are W (PᵀW)⁻¹ Qᵀ on the original
 * scale. Leave-one-out cross-validation gives PRESS and Q² for each number of components, and the
 * VIP score (variable importance in projection) says which predictors carry the model.
 */
import { invert } from './linalg';

export interface PlsFit {
  /** coef[predictor][response] on the original scale, and the intercept per response. */
  coef: number[][];
  intercept: number[];
  /** Per component: share of X variance and of Y variance explained (standardized). */
  r2x: number[];
  r2y: number[];
  /** weights[predictor][component] (unit length), loadings P[predictor][component]. */
  weights: number[][];
  xLoadings: number[][];
  yLoadings: number[][];
  scores: number[][];
  vip: number[];
}

export interface PlsResult extends PlsFit {
  xVars: string[];
  yVars: string[];
  n: number;
  nComponents: number;
  chosenBy: 'given' | 'cross-validation';
  /** Leave-one-out, for 1..maxComponents components. */
  press: number[];
  q2: number[];
  fitted: number[][];
  rmse: number[];
  r2: number[];
}

const colMean = (M: number[][], j: number) => M.reduce((s, r) => s + r[j], 0) / M.length;

function standardize(M: number[][]) {
  const n = M.length;
  const m = M[0].length;
  const mean = Array.from({ length: m }, (_, j) => colMean(M, j));
  const sd = Array.from({ length: m }, (_, j) => Math.sqrt(M.reduce((s, r) => s + (r[j] - mean[j]) ** 2, 0) / (n - 1)));
  const s = sd.map((v) => (v > 0 ? v : 1));
  return { Z: M.map((r) => r.map((v, j) => (v - mean[j]) / s[j])), mean, sd: s };
}

export function plsFit(X: number[][], Y: number[][], A: number): PlsFit {
  const p = X[0].length;
  const q = Y[0].length;
  const sx = standardize(X);
  const sy = standardize(Y);
  const Xk = sx.Z.map((r) => [...r]);
  const Yk = sy.Z.map((r) => [...r]);
  const ssX = Xk.reduce((s, r) => s + r.reduce((a, v) => a + v * v, 0), 0);
  const ssY = Yk.reduce((s, r) => s + r.reduce((a, v) => a + v * v, 0), 0);
  const Wm: number[][] = [];
  const Pm: number[][] = [];
  const Qm: number[][] = [];
  const T: number[][] = [];
  const r2x: number[] = [];
  const r2y: number[] = [];
  for (let a = 0; a < A; a++) {
    // Power iteration for the leading singular vectors of XᵀY.
    let yScore = Yk.map((r) => r[Math.max(0, Yk[0].findIndex((_, j) => Yk.some((rr) => Math.abs(rr[j]) > 1e-12)))]);
    let w = new Array<number>(p).fill(0);
    let wOld = new Array<number>(p).fill(100);
    for (let it = 0; it < 2000; it++) {
      const yy = yScore.reduce((s, v) => s + v * v, 0) || 1;
      w = Array.from({ length: p }, (_, j) => Xk.reduce((s, r, i) => s + r[j] * yScore[i], 0) / yy);
      const wn = Math.sqrt(w.reduce((s, v) => s + v * v, 0)) || 1;
      w = w.map((v) => v / wn);
      const t = Xk.map((r) => r.reduce((s, v, j) => s + v * w[j], 0));
      const tt = t.reduce((s, v) => s + v * v, 0) || 1;
      const c = Array.from({ length: q }, (_, j) => Yk.reduce((s, r, i) => s + r[j] * t[i], 0) / tt);
      const cc = c.reduce((s, v) => s + v * v, 0) || 1;
      yScore = Yk.map((r) => r.reduce((s, v, j) => s + v * c[j], 0) / cc);
      const d = w.reduce((s, v, j) => s + (v - wOld[j]) ** 2, 0);
      if (d < 1e-24 || q === 1) break;
      wOld = w;
    }
    const big = w.reduce((bi, v, j) => (Math.abs(v) > Math.abs(w[bi]) ? j : bi), 0);
    if (w[big] < 0) w = w.map((v) => -v);
    const t = Xk.map((r) => r.reduce((s, v, j) => s + v * w[j], 0));
    const tt = t.reduce((s, v) => s + v * v, 0);
    if (!(tt > 1e-14)) throw new Error(`Only ${a} components can be extracted from these data.`);
    const pl = Array.from({ length: p }, (_, j) => Xk.reduce((s, r, i) => s + r[j] * t[i], 0) / tt);
    const ql = Array.from({ length: q }, (_, j) => Yk.reduce((s, r, i) => s + r[j] * t[i], 0) / tt);
    Xk.forEach((r, i) => r.forEach((_, j) => (r[j] -= t[i] * pl[j])));
    Yk.forEach((r, i) => r.forEach((_, j) => (r[j] -= t[i] * ql[j])));
    Wm.push(w);
    Pm.push(pl);
    Qm.push(ql);
    T.push(t);
    r2x.push((tt * pl.reduce((s, v) => s + v * v, 0)) / ssX);
    r2y.push((tt * ql.reduce((s, v) => s + v * v, 0)) / ssY);
  }
  // Rotations R = W (PᵀW)⁻¹; B = R Qᵀ (standardized).
  const PtW = Array.from({ length: A }, (_, a) => Array.from({ length: A }, (_, b) => Pm[a].reduce((s, v, j) => s + v * Wm[b][j], 0)));
  const inv = invert(PtW);
  if (!inv) throw new Error('The components are not independent.');
  const Rm = Array.from({ length: p }, (_, j) => Array.from({ length: A }, (_, a) => Wm.reduce((s, w, b) => s + w[j] * inv[b][a], 0)));
  const Bs = Rm.map((r) => Array.from({ length: q }, (_, k) => r.reduce((s, v, a) => s + v * Qm[a][k], 0)));
  const coef = Bs.map((r, j) => r.map((b, k) => (b * sy.sd[k]) / sx.sd[j]));
  const intercept = Array.from({ length: q }, (_, k) => sy.mean[k] - coef.reduce((s, r, j) => s + r[k] * sx.mean[j], 0));
  // VIP from the Y variance each component explains.
  const ssa = T.map((t, a) => t.reduce((s, v) => s + v * v, 0) * Qm[a].reduce((s, v) => s + v * v, 0));
  const ssTot = ssa.reduce((s, v) => s + v, 0);
  const vip = Array.from({ length: p }, (_, j) => Math.sqrt((p * ssa.reduce((s, v, a) => s + v * Wm[a][j] ** 2, 0)) / ssTot));
  return {
    coef,
    intercept,
    r2x,
    r2y,
    weights: Array.from({ length: p }, (_, j) => Wm.map((w) => w[j])),
    xLoadings: Array.from({ length: p }, (_, j) => Pm.map((pl) => pl[j])),
    yLoadings: Array.from({ length: q }, (_, k) => Qm.map((ql) => ql[k])),
    scores: T[0].map((_, i) => T.map((t) => t[i])),
    vip,
  };
}

const predict = (f: PlsFit, x: number[]) => f.intercept.map((b, k) => b + f.coef.reduce((s, r, j) => s + r[k] * x[j], 0));

/** X[row][predictor], Y[row][response]. Without nComponents, picks the count with the highest leave-one-out Q². */
export function pls(X: number[][], Y: number[][], xVars: string[], yVars: string[], nComponents?: number): PlsResult {
  const n = X.length;
  const p = xVars.length;
  if (p < 1 || yVars.length < 1) throw new Error('Choose at least one predictor and one response.');
  if (n < 4) throw new Error('PLS needs at least four rows.');
  const maxA = Math.max(1, Math.min(p, n - 2, 10, nComponents ?? 10));
  const yMean = yVars.map((_, k) => colMean(Y, k));
  // PRESS on the original scale, pooled over responses after dividing by each response's SS.
  const ssK = yVars.map((_, k) => Y.reduce((s, r) => s + (r[k] - yMean[k]) ** 2, 0) || 1);
  const press = new Array<number>(maxA).fill(0);
  for (let i = 0; i < n; i++) {
    const Xi = X.filter((_, j) => j !== i);
    const Yi = Y.filter((_, j) => j !== i);
    for (let A = 1; A <= maxA; A++) {
      let f: PlsFit;
      try {
        f = plsFit(Xi, Yi, A);
      } catch {
        press[A - 1] = Infinity;
        continue;
      }
      const pr = predict(f, X[i]);
      press[A - 1] += pr.reduce((s, v, k) => s + (Y[i][k] - v) ** 2 / ssK[k], 0);
    }
  }
  const q2 = press.map((v) => 1 - v / yVars.length);
  let A = nComponents ?? 1;
  if (nComponents == null) {
    let best = -Infinity;
    q2.forEach((v, a) => {
      if (v > best + 1e-12) {
        best = v;
        A = a + 1;
      }
    });
  }
  const f = plsFit(X, Y, A);
  const fitted = X.map((x) => predict(f, x));
  const rmse = yVars.map((_, k) => Math.sqrt(fitted.reduce((s, r, i) => s + (Y[i][k] - r[k]) ** 2, 0) / n));
  const r2 = yVars.map((_, k) => 1 - fitted.reduce((s, r, i) => s + (Y[i][k] - r[k]) ** 2, 0) / ssK[k]);
  return { ...f, xVars, yVars, n, nComponents: A, chosenBy: nComponents == null ? 'cross-validation' : 'given', press, q2, fitted, rmse, r2 };
}
