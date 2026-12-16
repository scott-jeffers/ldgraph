/**
 * Principal component analysis (Jolliffe, Principal Component Analysis, 2nd ed., 2002) of
 * standardized variables via the Jacobi eigenvalue method, and Deming regression
 * (Deming 1943; Linnet 1990, Clin Chem 36:1606) with jackknife standard errors.
 */
import { qt, tTwoTailed } from './distributions';

/** Eigenvalues (descending) and unit eigenvectors (columns) of a symmetric matrix. */
export function symmetricEigen(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length;
  const a = A.map((r) => [...r]);
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2;
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = a.map((r, i) => [r[i], i] as const).sort((x, y) => y[0] - x[0]);
  return {
    values: order.map(([val]) => val),
    vectors: v.map((row) => order.map(([, i]) => row[i])),
  };
}

export interface PCA {
  n: number;
  eigenvalues: number[];
  proportion: number[];
  cumulative: number[];
  /** loadings[variable][component]: eigenvector × √eigenvalue (correlation of variable with PC). */
  loadings: number[][];
  /** eigenvectors[variable][component], sign set so each column's largest entry is positive. */
  eigenvectors: number[][];
  /** scores[row][component] of the standardized data. */
  scores: number[][];
}

/** rows[subject][variable]; variables are standardized (correlation-matrix PCA). */
export function pca(rows: number[][]): PCA {
  const n = rows.length;
  const k = rows[0]?.length ?? 0;
  if (k < 2) throw new Error('PCA needs at least two variables.');
  if (n < 3) throw new Error('PCA needs at least three complete rows.');
  const m = Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const sd = Array.from({ length: k }, (_, j) => Math.sqrt(rows.reduce((s, r) => s + (r[j] - m[j]) ** 2, 0) / (n - 1)));
  if (sd.some((s) => !(s > 0))) throw new Error('A variable has the same value in every row.');
  const z = rows.map((r) => r.map((v, j) => (v - m[j]) / sd[j]));
  const R = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => z.reduce((s, r) => s + r[i] * r[j], 0) / (n - 1)));
  const { values, vectors } = symmetricEigen(R);
  // A fixed sign for each component: its largest-magnitude coefficient is positive.
  for (let c = 0; c < k; c++) {
    let big = 0;
    for (let j = 0; j < k; j++) if (Math.abs(vectors[j][c]) > Math.abs(vectors[big][c])) big = j;
    if (vectors[big][c] < 0) for (let j = 0; j < k; j++) vectors[j][c] = -vectors[j][c];
  }
  const total = values.reduce((s, v) => s + v, 0);
  let run = 0;
  return {
    n,
    eigenvalues: values,
    proportion: values.map((v) => v / total),
    cumulative: values.map((v) => (run += v) / total),
    loadings: vectors.map((row) => row.map((e, c) => e * Math.sqrt(Math.max(0, values[c])))),
    eigenvectors: vectors,
    scores: z.map((r) => vectors[0].map((_, c) => r.reduce((s, v, j) => s + v * vectors[j][c], 0))),
  };
}

export interface Deming {
  n: number;
  slope: number;
  intercept: number;
  slopeSE: number;
  interceptSE: number;
  slopeCI: [number, number];
  interceptCI: [number, number];
  /** P of slope = 1 and of intercept = 0, the usual method-comparison questions. */
  pSlope1: number;
  pIntercept0: number;
}

function demingFit(x: number[], y: number[], lambda: number) {
  const n = x.length;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
  }
  const d = syy - lambda * sxx;
  const slope = (d + Math.sqrt(d * d + 4 * lambda * sxy * sxy)) / (2 * sxy);
  return { slope, intercept: my - slope * mx };
}

/** lambda = (SD of Y error / SD of X error)²; 1 when both methods are equally imprecise. */
export function demingRegression(x: number[], y: number[], lambda = 1, confidence = 0.95): Deming {
  const n = x.length;
  if (n < 3) throw new Error('Deming regression needs at least three pairs.');
  const f = demingFit(x, y, lambda);
  const jk = x.map((_, i) => demingFit(x.filter((_, j) => j !== i), y.filter((_, j) => j !== i), lambda));
  const se = (vals: number[]) => {
    const m = vals.reduce((s, v) => s + v, 0) / n;
    return Math.sqrt(((n - 1) / n) * vals.reduce((s, v) => s + (v - m) ** 2, 0));
  };
  const slopeSE = se(jk.map((j) => j.slope));
  const interceptSE = se(jk.map((j) => j.intercept));
  const tq = qt(1 - (1 - confidence) / 2, n - 2);
  return {
    n,
    slope: f.slope,
    intercept: f.intercept,
    slopeSE,
    interceptSE,
    slopeCI: [f.slope - tq * slopeSE, f.slope + tq * slopeSE],
    interceptCI: [f.intercept - tq * interceptSE, f.intercept + tq * interceptSE],
    pSlope1: tTwoTailed((f.slope - 1) / slopeSE, n - 2),
    pIntercept0: tTwoTailed(f.intercept / interceptSE, n - 2),
  };
}
