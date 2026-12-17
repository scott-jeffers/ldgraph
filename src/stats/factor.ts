/**
 * Exploratory factor analysis by maximum likelihood on standardized variables, fitted with the
 * SVD-based EM iteration of Barber (Bayesian Reasoning and Machine Learning, 2012, algorithm 21.1),
 * then an orthogonal varimax rotation (Kaiser 1958, Psychometrika 23:187) in its raw form.
 * Also Bartlett's test of sphericity (Bartlett 1951) and the Kaiser-Meyer-Olkin measure
 * (Kaiser 1974, Psychometrika 39:31), which say whether the correlations are worth factoring.
 */
import { chiSqUpper } from './distributions';
import { det } from './discriminant';
import { invert } from './linalg';
import { symmetricEigen } from './pcaDeming';

export interface FactorResult {
  vars: string[];
  n: number;
  nFactors: number;
  rotation: 'varimax' | 'none';
  /** Eigenvalues of the correlation matrix (for the eigenvalue-over-1 rule and a scree plot). */
  eigenvalues: number[];
  /** loadings[variable][factor] after rotation. */
  loadings: number[][];
  communality: number[];
  uniqueness: number[];
  /** Variance (sum of squared loadings) each factor explains, and as a share of all variables. */
  ssLoadings: number[];
  proportion: number[];
  logLik: number;
  bartlett: { chi2: number; df: number; p: number };
  kmo: number;
  kmoVar: number[];
}

/** Raw varimax: returns the rotated loadings (rows = variables). */
export function varimax(A: number[][], tol = 1e-6, maxIter = 100): number[][] {
  const p = A.length;
  const m = A[0].length;
  if (m < 2) return A.map((r) => [...r]);
  let R: number[][] = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)));
  let v = 0;
  const mul = (X: number[][], Y: number[][]) => X.map((r) => Y[0].map((_, j) => r.reduce((s, x, k) => s + x * Y[k][j], 0)));
  for (let it = 0; it < maxIter; it++) {
    const C = mul(A, R);
    const colSq = Array.from({ length: m }, (_, j) => C.reduce((s, r) => s + r[j] ** 2, 0) / p);
    const D = C.map((r) => r.map((c, j) => c ** 3 - c * colSq[j]));
    // M = Aᵀ D; the update is U Vᵀ from M's SVD, which equals M (MᵀM)^(−1/2).
    const M = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => A.reduce((s, r, i) => s + r[a] * D[i][b], 0)));
    const MtM = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => M.reduce((s, r) => s + r[a] * r[b], 0)));
    const e = symmetricEigen(MtM);
    const sv = e.values.map((x) => Math.sqrt(Math.max(x, 0)));
    if (sv.some((s) => s < 1e-14)) break;
    const inv = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => e.vectors[a].reduce((s, x, k) => s + (x * e.vectors[b][k]) / sv[k], 0)));
    R = mul(M, inv);
    const vNew = sv.reduce((a, b) => a + b, 0);
    if (v !== 0 && vNew < v * (1 + tol)) break;
    v = vNew;
  }
  return mul(A, R);
}

/** rows[subject][variable]. */
export function factorAnalysis(rows: number[][], vars: string[], nFactors?: number, rotation: 'varimax' | 'none' = 'varimax'): FactorResult {
  const n = rows.length;
  const p = vars.length;
  if (p < 3) throw new Error('Factor analysis needs at least three variables.');
  if (n <= p) throw new Error('Factor analysis needs more rows than variables.');
  const mean = vars.map((_, j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const sd = vars.map((_, j) => Math.sqrt(rows.reduce((s, r) => s + (r[j] - mean[j]) ** 2, 0) / n));
  if (sd.some((s) => !(s > 0))) throw new Error('A variable has the same value in every row.');
  const Z = rows.map((r) => r.map((v, j) => (v - mean[j]) / sd[j]));
  // Correlation matrix (divisor n, as the variables are standardized with divisor n).
  const Rm = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => Z.reduce((s, r) => s + r[a] * r[b], 0) / n));
  const eigenvalues = symmetricEigen(Rm).values;
  const k = nFactors ?? Math.max(1, eigenvalues.filter((e) => e > 1).length);
  if (k < 1 || k > p - 1) throw new Error(`Choose between 1 and ${p - 1} factors.`);

  // EM with the SVD of Z / (√ψ √n): eigen of D^(−1/2) R D^(−1/2) where D = diag(ψ).
  let psi = new Array<number>(p).fill(1);
  let W: number[][] = [];
  let ll = -Infinity;
  const llconst = p * Math.log(2 * Math.PI) + k;
  for (let it = 0; it < 5000; it++) {
    const sp = psi.map((x) => Math.sqrt(x) + 1e-12);
    const C = Rm.map((r, a) => r.map((v, b) => v / (sp[a] * sp[b])));
    const e = symmetricEigen(C);
    const s = e.values.slice(0, k);
    const total = C.reduce((t, r, i) => t + r[i], 0);
    const unexp = total - s.reduce((a, b) => a + b, 0);
    W = Array.from({ length: k }, (_, f) => e.vectors.map((row, j) => Math.sqrt(Math.max(s[f] - 1, 0)) * row[f] * sp[j]));
    let nl = llconst + s.reduce((a, b) => a + Math.log(b), 0) + unexp + psi.reduce((a, b) => a + Math.log(b), 0);
    nl *= -n / 2;
    if (nl - ll < 1e-10) {
      ll = nl;
      break;
    }
    ll = nl;
    psi = psi.map((_, j) => Math.max(1 - W.reduce((t, w) => t + w[j] ** 2, 0), 1e-12));
  }
  let L = vars.map((_, j) => W.map((w) => w[j]));
  if (rotation === 'varimax') L = varimax(L);
  // Order factors by variance explained; make each factor's largest loading positive.
  const ss0 = Array.from({ length: k }, (_, f) => L.reduce((s, r) => s + r[f] ** 2, 0));
  const order = ss0.map((v, f) => [v, f] as const).sort((a, b) => b[0] - a[0]).map(([, f]) => f);
  L = L.map((r) => order.map((f) => r[f]));
  for (let f = 0; f < k; f++) {
    const big = L.reduce((bi, r, j) => (Math.abs(r[f]) > Math.abs(L[bi][f]) ? j : bi), 0);
    if (L[big][f] < 0) L.forEach((r) => (r[f] = -r[f]));
  }
  const communality = L.map((r) => r.reduce((s, x) => s + x * x, 0));
  const ssLoadings = Array.from({ length: k }, (_, f) => L.reduce((s, r) => s + r[f] ** 2, 0));

  const dR = det(Rm);
  const bchi = -(n - 1 - (2 * p + 5) / 6) * Math.log(dR);
  const bdf = (p * (p - 1)) / 2;
  const Ri = invert(Rm);
  let kmo = NaN;
  let kmoVar = vars.map(() => NaN);
  if (Ri) {
    const partial = Ri.map((r, a) => r.map((v, b) => -v / Math.sqrt(Ri[a][a] * Ri[b][b])));
    let r2 = 0;
    let q2 = 0;
    kmoVar = vars.map((_, a) => {
      let ra = 0;
      let qa = 0;
      for (let b = 0; b < p; b++)
        if (a !== b) {
          ra += Rm[a][b] ** 2;
          qa += partial[a][b] ** 2;
        }
      r2 += ra;
      q2 += qa;
      return ra / (ra + qa);
    });
    kmo = r2 / (r2 + q2);
  }
  return {
    vars,
    n,
    nFactors: k,
    rotation,
    eigenvalues,
    loadings: L,
    communality,
    uniqueness: communality.map((c) => 1 - c),
    ssLoadings,
    proportion: ssLoadings.map((s) => s / p),
    logLik: ll,
    bartlett: { chi2: bchi, df: bdf, p: chiSqUpper(bchi, bdf) },
    kmo,
    kmoVar,
  };
}
