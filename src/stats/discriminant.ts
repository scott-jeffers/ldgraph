/**
 * Linear discriminant analysis (Fisher 1936, Ann Eugen 7:179; Rencher & Christensen, Methods of
 * Multivariate Analysis, 3rd ed., 2012, ch. 8-9). Groups share one pooled within-group covariance
 * matrix (divisor N − k); priors are the group proportions. Classification uses the linear
 * classification functions, so posterior probabilities match the usual Gaussian LDA. Canonical
 * discriminant functions are the eigenvectors of W⁻¹B, scaled to unit pooled within-group variance,
 * with Bartlett's chi-square test of the remaining functions and Wilks' lambda with Rao's F.
 */
import { chiSqUpper, fUpper } from './distributions';
import { invert } from './linalg';
import { symmetricEigen } from './pcaDeming';

export interface Discriminant {
  groups: string[];
  vars: string[];
  n: number[];
  means: number[][];
  priors: number[];
  /** Linear classification functions: constant then one coefficient per variable, per group. */
  classify: { constant: number; coef: number[] }[];
  /** Canonical discriminant functions. */
  functions: { eigenvalue: number; proportion: number; canonicalR: number; raw: number[]; standardized: number[]; chi2: number; df: number; p: number }[];
  centroids: number[][];
  wilks: { lambda: number; F: number; df1: number; df2: number; p: number };
  predicted: number[];
  posterior: number[][];
  /** Leave-one-out (jackknifed) predictions. */
  looPredicted: number[];
  /** confusion[actual][predicted], resubstitution and leave-one-out. */
  confusion: number[][];
  looConfusion: number[][];
  accuracy: number;
  looAccuracy: number;
}

/** Determinant by Gaussian elimination with partial pivoting. */
export function det(A: number[][]): number {
  const n = A.length;
  const M = A.map((r) => [...r]);
  let d = 1;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (M[piv][c] === 0) return 0;
    if (piv !== c) {
      [M[c], M[piv]] = [M[piv], M[c]];
      d = -d;
    }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return d;
}

/** Lower-triangular Cholesky factor, or null when A is not positive definite. */
export function cholesky(A: number[][]): number[][] | null {
  const n = A.length;
  const L = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 1e-12 * Math.max(1, Math.abs(A[i][i]))) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  return L;
}

function fitClassify(X: number[][], g: number[], k: number) {
  const p = X[0].length;
  const N = X.length;
  const n = new Array<number>(k).fill(0);
  const means = Array.from({ length: k }, () => new Array<number>(p).fill(0));
  X.forEach((r, i) => {
    n[g[i]]++;
    r.forEach((v, j) => (means[g[i]][j] += v));
  });
  means.forEach((m, c) => m.forEach((_, j) => (m[j] /= n[c])));
  const W = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  X.forEach((r, i) => {
    const d = r.map((v, j) => v - means[g[i]][j]);
    for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) W[a][b] += d[a] * d[b];
  });
  const S = W.map((r) => r.map((v) => v / (N - k)));
  const Si = invert(S);
  if (!Si) throw new Error('The pooled covariance matrix is singular: a variable is constant within groups, or one variable is a combination of others.');
  const priors = n.map((c) => c / N);
  const classify = means.map((m, c) => {
    const coef = Si.map((row) => row.reduce((s, v, j) => s + v * m[j], 0));
    const constant = -0.5 * coef.reduce((s, v, j) => s + v * m[j], 0) + Math.log(priors[c]);
    return { constant, coef };
  });
  return { n, means, W, S, priors, classify };
}

function scoreRow(cl: { constant: number; coef: number[] }[], x: number[]) {
  const s = cl.map((c) => c.constant + c.coef.reduce((a, v, j) => a + v * x[j], 0));
  const mx = Math.max(...s);
  const e = s.map((v) => Math.exp(v - mx));
  const tot = e.reduce((a, b) => a + b, 0);
  return { post: e.map((v) => v / tot), best: s.indexOf(mx) };
}

/** X[row][variable], g[row] = group index 0..k−1. */
export function discriminant(X: number[][], g: number[], groups: string[], vars: string[]): Discriminant {
  const k = groups.length;
  const N = X.length;
  const p = vars.length;
  if (k < 2) throw new Error('Discriminant analysis needs at least two groups.');
  if (N - k < p) throw new Error('There are too few rows for this many variables: you need more rows than variables plus groups.');
  const f = fitClassify(X, g, k);
  if (f.n.some((c) => c < 2)) throw new Error('Every group needs at least two rows.');
  const grand = Array.from({ length: p }, (_, j) => X.reduce((s, r) => s + r[j], 0) / N);
  const B = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  f.means.forEach((m, c) => {
    const d = m.map((v, j) => v - grand[j]);
    for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) B[a][b] += f.n[c] * d[a] * d[b];
  });
  const T = f.W.map((r, a) => r.map((v, b) => v + B[a][b]));
  const lambda = det(f.W) / det(T);
  // Rao's F approximation (as in the usual MANOVA tables).
  const q = k - 1;
  const v = N - k;
  const r = v - (p - q + 1) / 2;
  const u = (p * q - 2) / 4;
  const t = p * p + q * q - 5 > 0 ? Math.sqrt((p * p * q * q - 4) / (p * p + q * q - 5)) : 1;
  const df1 = p * q;
  const df2 = r * t - 2 * u;
  const lt = lambda ** (1 / t);
  const F = ((1 - lt) / lt) * (df2 / df1);
  const wilks = { lambda, F, df1, df2, p: fUpper(F, df1, df2) };

  // Canonical functions: W = L Lᵀ, eigen of L⁻¹ B L⁻ᵀ.
  const L = cholesky(f.W);
  if (!L) throw new Error('The within-group matrix is singular.');
  const Li = invert(L)!;
  const M = Li.map((ri) => Li.map((rj) => ri.reduce((s, a, x) => s + a * rj.reduce((s2, b, y) => s2 + B[x][y] * b, 0), 0)));
  const eig = symmetricEigen(M);
  const nf = Math.min(p, k - 1);
  const totalEig = eig.values.slice(0, nf).reduce((a, b) => a + Math.max(0, b), 0);
  const functions = Array.from({ length: nf }, (_, i) => {
    const ev = Math.max(0, eig.values[i]);
    const uvec = eig.vectors.map((row) => row[i]);
    // a = L⁻ᵀ u, scaled so aᵀ S a = 1 (unit pooled within-group variance).
    let a = Array.from({ length: p }, (_, j) => Li.reduce((s, row, x) => s + row[j] * uvec[x], 0));
    const varA = a.reduce((s, ai, x) => s + ai * a.reduce((s2, aj, y) => s2 + f.S[x][y] * aj, 0), 0);
    a = a.map((x) => x / Math.sqrt(varA));
    // Sign: the largest standardized coefficient is positive.
    const std = a.map((x, j) => x * Math.sqrt(f.S[j][j]));
    const big = std.reduce((bi, x, j) => (Math.abs(x) > Math.abs(std[bi]) ? j : bi), 0);
    const sgn = std[big] < 0 ? -1 : 1;
    let prodRest = 1;
    for (let j = i; j < nf; j++) prodRest *= 1 / (1 + Math.max(0, eig.values[j]));
    const chi2 = -(N - 1 - (p + k) / 2) * Math.log(prodRest);
    const df = (p - i) * (k - 1 - i);
    return {
      eigenvalue: ev,
      proportion: totalEig > 0 ? ev / totalEig : 0,
      canonicalR: Math.sqrt(ev / (1 + ev)),
      raw: a.map((x) => sgn * x),
      standardized: std.map((x) => sgn * x),
      chi2,
      df,
      p: chiSqUpper(chi2, df),
    };
  });
  const centroids = f.means.map((m) => functions.map((fn) => fn.raw.reduce((s, a, j) => s + a * (m[j] - grand[j]), 0)));

  const predicted: number[] = [];
  const posterior: number[][] = [];
  X.forEach((x) => {
    const s = scoreRow(f.classify, x);
    predicted.push(s.best);
    posterior.push(s.post);
  });
  const looPredicted = X.map((x, i) => {
    const Xi = X.filter((_, j) => j !== i);
    const gi = g.filter((_, j) => j !== i);
    try {
      return scoreRow(fitClassify(Xi, gi, k).classify, x).best;
    } catch {
      return -1;
    }
  });
  const conf = (pred: number[]) => {
    const c = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    pred.forEach((pp, i) => pp >= 0 && c[g[i]][pp]++);
    return c;
  };
  const acc = (pred: number[]) => pred.filter((pp, i) => pp === g[i]).length / N;
  return {
    groups,
    vars,
    n: f.n,
    means: f.means,
    priors: f.priors,
    classify: f.classify,
    functions,
    centroids,
    wilks,
    predicted,
    posterior,
    looPredicted,
    confusion: conf(predicted),
    looConfusion: conf(looPredicted),
    accuracy: acc(predicted),
    looAccuracy: acc(looPredicted),
  };
}
