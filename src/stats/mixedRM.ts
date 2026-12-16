/**
 * Mixed-effects model for one-way repeated measures with missing values: treatment as a
 * fixed effect, subject as a random intercept, fit by REML (Laird & Ware 1982; Patterson &
 * Thompson 1971). With one variance ratio γ = σ²subject / σ², the REML likelihood is profiled
 * over γ and maximized by golden-section search. The treatment effect is tested with a Wald
 * F and between-within denominator degrees of freedom (N − subjects − (k − 1)).
 */
import { fUpper } from './distributions';
import { invert } from './linalg';

export interface MixedRMResult {
  subjects: number;
  n: number;
  k: number;
  /** Estimated treatment means (GLS). */
  means: number[];
  /** Covariance of the treatment means. */
  cov: number[][];
  sigma2: number;
  sigma2Subject: number;
  F: number;
  dfn: number;
  dfd: number;
  p: number;
  reml: number;
}

/** rows[subject][treatment], null where missing. Subjects with no values are ignored. */
export function mixedRM(rows: (number | null)[][]): MixedRMResult {
  const k = rows[0]?.length ?? 0;
  const subj = rows
    .map((r) => r.map((v, j) => (v != null && Number.isFinite(v) ? { j, y: v } : null)).filter((v): v is { j: number; y: number } => !!v))
    .filter((s) => s.length);
  const S = subj.length;
  const N = subj.reduce((a, s) => a + s.length, 0);
  if (k < 2) throw new Error('Choose at least two treatments.');
  for (let j = 0; j < k; j++) if (!subj.some((s) => s.some((o) => o.j === j))) throw new Error('Every treatment needs at least one value.');
  const dfd = N - S - (k - 1);
  if (dfd < 1) throw new Error('Not enough values to fit the mixed model.');
  // Fixed effects: one mean per treatment (cell-means coding), p = k.
  const fit = (g: number) => {
    const XtVX = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const XtVy = new Array<number>(k).fill(0);
    let logdet = 0;
    for (const s of subj) {
      const m = s.length;
      const c = g / (1 + m * g); // V0⁻¹ = I − c·J
      logdet += Math.log(1 + m * g);
      const cnt = new Array<number>(k).fill(0);
      let sy = 0;
      for (const o of s) {
        cnt[o.j]++;
        sy += o.y;
      }
      for (const o of s) {
        XtVX[o.j][o.j] += 1;
        XtVy[o.j] += o.y;
      }
      for (let a = 0; a < k; a++) {
        if (!cnt[a]) continue;
        XtVy[a] -= c * cnt[a] * sy;
        for (let b = 0; b < k; b++) XtVX[a][b] -= c * cnt[a] * cnt[b];
      }
    }
    const inv = invert(XtVX);
    if (!inv) return null;
    const beta = inv.map((r) => r.reduce((s, v, j) => s + v * XtVy[j], 0));
    let rss = 0;
    for (const s of subj) {
      const m = s.length;
      const c = g / (1 + m * g);
      const r = s.map((o) => o.y - beta[o.j]);
      const sr = r.reduce((a, v) => a + v, 0);
      rss += r.reduce((a, v) => a + v * v, 0) - c * sr * sr;
    }
    const sigma2 = rss / (N - k);
    // log|XᵀV0⁻¹X| from the inverse's determinant, by LU on a copy.
    const ldXV = logDet(XtVX);
    const reml = -0.5 * ((N - k) * Math.log(sigma2) + logdet + ldXV + (N - k) * (1 + Math.log(2 * Math.PI)));
    return { beta, inv, sigma2, reml };
  };
  // Golden-section search on log γ.
  let lo = -12;
  let hi = 8;
  const f = (lg: number) => fit(Math.exp(lg))?.reml ?? -Infinity;
  const gr = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - gr * (hi - lo);
  let x2 = lo + gr * (hi - lo);
  let f1 = f(x1);
  let f2 = f(x2);
  for (let it = 0; it < 200 && hi - lo > 1e-10; it++) {
    if (f1 < f2) {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + gr * (hi - lo);
      f2 = f(x2);
    } else {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - gr * (hi - lo);
      f1 = f(x1);
    }
  }
  // γ = 0 (no subject variance) is on the boundary; take it if it is better.
  let g = Math.exp((lo + hi) / 2);
  const at0 = fit(0);
  if (at0 && at0.reml > (fit(g)?.reml ?? -Infinity)) g = 0;
  const best = fit(g)!;
  const cov = best.inv.map((r) => r.map((v) => v * best.sigma2));
  // H0: all means equal. L = differences from the first mean, q = k − 1.
  const q = k - 1;
  const Lb = Array.from({ length: q }, (_, i) => best.beta[i + 1] - best.beta[0]);
  const LCL = Array.from({ length: q }, (_, i) =>
    Array.from({ length: q }, (_, j) => cov[i + 1][j + 1] - cov[i + 1][0] - cov[0][j + 1] + cov[0][0]),
  );
  const LCLi = invert(LCL)!;
  const W = Lb.reduce((s, v, i) => s + v * LCLi[i].reduce((t, w, j) => t + w * Lb[j], 0), 0);
  const F = W / q;
  return { subjects: S, n: N, k, means: best.beta, cov, sigma2: best.sigma2, sigma2Subject: g * best.sigma2, F, dfn: q, dfd, p: fUpper(F, q, dfd), reml: best.reml };
}

function logDet(A: number[][]): number {
  const n = A.length;
  const a = A.map((r) => [...r]);
  let ld = 0;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
    [a[i], a[piv]] = [a[piv], a[i]];
    ld += Math.log(Math.abs(a[i][i]));
    for (let r = i + 1; r < n; r++) {
      const f = a[r][i] / a[i][i];
      for (let c = i; c < n; c++) a[r][c] -= f * a[i][c];
    }
  }
  return ld;
}
