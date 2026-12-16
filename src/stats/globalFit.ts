/**
 * Global (shared-parameter) curve fitting and model comparison.
 *
 * Several data sets are fitted to one equation at once; each parameter is either shared
 * by all data sets or fitted separately to each. Comparing a model with a parameter
 * shared against one with it separate answers "is this parameter different between the
 * data sets?" by the extra sum-of-squares F test and by Akaike's information criterion
 * corrected for small samples (AICc), following Motulsky and Christopoulos, Fitting Models
 * to Biological Data Using Linear and Nonlinear Regression (Oxford University Press, 2004),
 * chapters 21 to 24 and 30.
 */
import { fUpper } from './distributions';
import { model, type Model, type ModelId } from './nonlinear';
import { solve as linalgSolve } from './linalg';

export interface GlobalFit {
  /** params[d] is the full parameter vector used for data set d. */
  params: number[][];
  ss: number;
  df: number;
  n: number;
  /** Number of fitted parameters. */
  k: number;
  converged: boolean;
}

/**
 * Least squares fit of every data set at once. shared[j] makes parameter j one value
 * for all data sets. Levenberg-Marquardt with a numeric Jacobian (Marquardt 1963).
 */
export function fitGlobal(id: ModelId | Model, sets: { x: number[]; y: number[] }[], shared: boolean[], init: number[][]): GlobalFit {
  const m = typeof id === 'string' ? model(id) : id;
  const P = m.params.length;
  const D = sets.length;
  // Map from the free vector to each data set's parameters.
  const index: number[][] = Array.from({ length: D }, () => new Array(P).fill(0));
  let k = 0;
  for (let j = 0; j < P; j++) {
    if (shared[j]) {
      for (let d = 0; d < D; d++) index[d][j] = k;
      k++;
    } else for (let d = 0; d < D; d++) index[d][j] = k++;
  }
  let theta = new Array(k).fill(0);
  for (let j = 0; j < P; j++) {
    if (shared[j]) theta[index[0][j]] = init.reduce((s, p) => s + p[j], 0) / D;
    else for (let d = 0; d < D; d++) theta[index[d][j]] = init[d][j];
  }
  const pts = sets.flatMap((s, d) => s.x.map((x, i) => ({ d, x, y: s.y[i] })));
  const n = pts.length;
  if (n <= k) throw new Error(`The global model has ${k} parameters, so it needs more than ${k} points.`);
  const paramsOf = (th: number[]) => index.map((row) => row.map((i) => th[i]));
  const resid = (th: number[]) => {
    const ps = paramsOf(th);
    return pts.map((p) => p.y - m.f(p.x, ps[p.d]));
  };
  const sse = (th: number[]) => resid(th).reduce((s, r) => s + r * r, 0);
  let cur = sse(theta);
  if (!Number.isFinite(cur)) throw new Error('The starting values give an undefined curve.');
  let lambda = 1e-3;
  let converged = false;
  for (let it = 0; it < 2000 && !converged; it++) {
    const r = resid(theta);
    const J = pts.map(() => new Array(k).fill(0));
    for (let c = 0; c < k; c++) {
      const h = 1e-7 * Math.max(Math.abs(theta[c]), 1e-3);
      const up = theta.slice();
      const dn = theta.slice();
      up[c] += h;
      dn[c] -= h;
      const pu = paramsOf(up);
      const pd = paramsOf(dn);
      pts.forEach((p, i) => (J[i][c] = (m.f(p.x, pu[p.d]) - m.f(p.x, pd[p.d])) / (2 * h)));
    }
    const JTJ = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
    const JTr = Array.from({ length: k }, (_, a) => J.reduce((s, row, i) => s + row[a] * r[i], 0));
    let improved = false;
    for (let tries = 0; tries < 30; tries++) {
      const A = JTJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-30 : v)));
      const step = linalgSolve(A, JTr);
      if (!step) {
        lambda *= 10;
        continue;
      }
      const next = theta.map((v, j) => v + step[j]);
      const s = sse(next);
      if (Number.isFinite(s) && s <= cur) {
        const rel = (cur - s) / Math.max(cur, 1e-300);
        const small = step.every((dv, j) => Math.abs(dv) <= 1e-10 * (Math.abs(theta[j]) + 1e-10));
        theta = next;
        cur = s;
        lambda = Math.max(lambda / 10, 1e-15);
        improved = true;
        if (rel < 1e-14 || small) converged = true;
        break;
      }
      lambda *= 10;
    }
    if (!improved) converged = true;
  }
  return { params: paramsOf(theta), ss: cur, df: n - k, n, k, converged };
}

export interface ModelComparison {
  simpler: GlobalFit;
  complex: GlobalFit;
  F: number;
  dfn: number;
  dfd: number;
  p: number;
  aiccSimple: number;
  aiccComplex: number;
  /** AICc(simple) − AICc(complex): positive favors the more complex model. */
  deltaAicc: number;
  /** Probability, by AICc, that the simpler model is correct. */
  probSimple: number;
}

/** AICc for least squares: N ln(SS/N) + 2K + 2K(K+1)/(N−K−1), with K = fitted parameters + 1 (for the variance). */
export function aicc(ss: number, n: number, params: number): number {
  const K = params + 1;
  return n * Math.log(ss / n) + 2 * K + (2 * K * (K + 1)) / (n - K - 1);
}

export function compareModels(simpler: GlobalFit, complex: GlobalFit): ModelComparison {
  const dfn = simpler.df - complex.df;
  const dfd = complex.df;
  const F = (simpler.ss - complex.ss) / dfn / (complex.ss / dfd);
  const a1 = aicc(simpler.ss, simpler.n, simpler.k);
  const a2 = aicc(complex.ss, complex.n, complex.k);
  const delta = a1 - a2;
  return {
    simpler,
    complex,
    F,
    dfn,
    dfd,
    p: F > 0 ? fUpper(F, dfn, dfd) : 1,
    aiccSimple: a1,
    aiccComplex: a2,
    deltaAicc: delta,
    probSimple: 1 / (1 + Math.exp(0.5 * delta)),
  };
}
