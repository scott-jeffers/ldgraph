/**
 * General linear model: factors and covariates together (ANCOVA, unbalanced factorial ANOVA),
 * with Type III sums of squares and least-squares (estimated marginal) means.
 *
 * Methods: Searle SR, Speed FM, Milliken GA. Population marginal means in the linear model:
 * an alternative to least squares means. Am Stat 1980;34:216-21 (LS means as equally weighted
 * averages of cell predictions, covariates held at their means). Type III tests compare the
 * full model with the model lacking each term, factors in sum-to-zero (effect) coding, as in
 * Searle SR. Linear Models for Unbalanced Data. Wiley, 1987, chapter 4. Pairwise differences
 * of LS means use the Tukey-Kramer adjustment (Kramer CY. Biometrics 1956;12:307-10) with
 * the residual degrees of freedom.
 */
import { fUpper, ptukey, qt, qtukey, tTwoTailed } from './distributions';
import { invert } from './linalg';

export interface GlmFactor {
  name: string;
  /** Level index (0-based) of each row. */
  codes: number[];
  levels: string[];
}
export interface GlmCovariate {
  name: string;
  values: number[];
}
export type GlmInteractions = 'none' | 'factors' | 'all';

export interface GlmTerm {
  name: string;
  ss: number;
  df: number;
  ms: number;
  F: number;
  p: number;
}
export interface GlmCoef {
  name: string;
  estimate: number;
  se: number;
  t: number;
  p: number;
  ci: [number, number];
}
export interface LsMean {
  level: string;
  mean: number;
  se: number;
  ci: [number, number];
  n: number;
}
export interface LsDiff {
  a: string;
  b: string;
  diff: number;
  se: number;
  t: number;
  p: number;
  ci: [number, number];
}
export interface GlmResult {
  n: number;
  terms: GlmTerm[];
  model: { ss: number; df: number; F: number; p: number };
  residual: { ss: number; df: number; ms: number };
  total: { ss: number; df: number };
  rSquared: number;
  adjRSquared: number;
  rmse: number;
  coefs: GlmCoef[];
  lsmeans: { factor: string; means: LsMean[]; diffs: LsDiff[] }[];
  /** Covariate means at which LS means are computed. */
  covMeans: { name: string; mean: number }[];
}

interface Col {
  name: string;
  term: number;
  values: number[];
}

/** Sum-to-zero code columns of a factor: level j (j < k−1) is 1, the last level is −1 in every column. */
function sumCode(level: number, k: number): number[] {
  return Array.from({ length: k - 1 }, (_, j) => (level === k - 1 ? -1 : level === j ? 1 : 0));
}

function fit(X: number[][], y: number[]) {
  const p = X[0].length;
  const XtX = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(XtX);
  if (!inv) return null;
  const Xty = Array.from({ length: p }, (_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
  const sse = y.reduce((s, v, i) => s + (v - X[i].reduce((u, x, j) => u + x * beta[j], 0)) ** 2, 0);
  return { beta, inv, sse };
}

export function generalLinearModel(
  y: number[],
  factors: GlmFactor[],
  covariates: GlmCovariate[],
  interactions: GlmInteractions = 'factors',
  confidence = 0.95,
): GlmResult {
  const n = y.length;
  if (!factors.length && !covariates.length) throw new Error('Choose at least one factor or covariate.');
  for (const f of factors) {
    const used = new Set(f.codes);
    if (used.size < 2) throw new Error(`${f.name} needs at least two levels with data.`);
  }
  // Keep only levels that occur, in their order.
  const F = factors.map((f) => {
    const present = f.levels.map((_, i) => i).filter((i) => f.codes.includes(i));
    const map = new Map(present.map((v, j) => [v, j]));
    return { name: f.name, codes: f.codes.map((c) => map.get(c)!), levels: present.map((i) => f.levels[i]), k: present.length };
  });

  const termNames: string[] = [];
  const cols: Col[] = [{ name: 'Intercept', term: -1, values: y.map(() => 1) }];
  const factorCols: number[][] = [];
  F.forEach((f) => {
    const t = termNames.push(f.name) - 1;
    const idx: number[] = [];
    for (let j = 0; j < f.k - 1; j++) {
      idx.push(cols.length);
      cols.push({ name: `${f.name} [${f.levels[j]}]`, term: t, values: f.codes.map((c) => sumCode(c, f.k)[j]) });
    }
    factorCols.push(idx);
  });
  const covCols: number[] = [];
  covariates.forEach((c) => {
    const t = termNames.push(c.name) - 1;
    covCols.push(cols.length);
    cols.push({ name: c.name, term: t, values: c.values.slice() });
  });
  type Inter = { a: number; b: number; kind: 'ff' | 'fc'; cols: number[] };
  const inters: Inter[] = [];
  if (interactions !== 'none') {
    for (let a = 0; a < F.length; a++)
      for (let b = a + 1; b < F.length; b++) {
        const t = termNames.push(`${F[a].name} × ${F[b].name}`) - 1;
        const idx: number[] = [];
        for (const ca of factorCols[a])
          for (const cb of factorCols[b]) {
            idx.push(cols.length);
            cols.push({ name: `${cols[ca].name} × ${cols[cb].name}`, term: t, values: y.map((_, i) => cols[ca].values[i] * cols[cb].values[i]) });
          }
        inters.push({ a, b, kind: 'ff', cols: idx });
      }
    if (interactions === 'all')
      for (let a = 0; a < F.length; a++)
        covariates.forEach((c, ci) => {
          const t = termNames.push(`${F[a].name} × ${c.name}`) - 1;
          const idx: number[] = [];
          for (const ca of factorCols[a]) {
            idx.push(cols.length);
            cols.push({ name: `${cols[ca].name} × ${c.name}`, term: t, values: y.map((_, i) => cols[ca].values[i] * c.values[i]) });
          }
          inters.push({ a, b: ci, kind: 'fc', cols: idx });
        });
  }

  const p = cols.length;
  if (n <= p) throw new Error('Not enough rows for this model: add data or leave out interactions.');
  const X = y.map((_, i) => cols.map((c) => c.values[i]));
  const full = fit(X, y);
  if (!full) throw new Error('The model could not be fit: some combination of factor levels has no data, or predictors are collinear. Try leaving out interactions.');
  const dfe = n - p;
  const mse = full.sse / dfe;
  const ybar = y.reduce((s, v) => s + v, 0) / n;
  const sst = y.reduce((s, v) => s + (v - ybar) ** 2, 0);

  const terms: GlmTerm[] = termNames.map((name, t) => {
    const keep = cols.map((c, j) => (c.term === t ? -1 : j)).filter((j) => j >= 0);
    const red = fit(
      X.map((r) => keep.map((j) => r[j])),
      y,
    );
    const df = p - keep.length;
    const ss = red ? red.sse - full.sse : NaN;
    const ms = ss / df;
    const Fv = ms / mse;
    return { name, ss, df, ms, F: Fv, p: fUpper(Fv, df, dfe) };
  });
  const ssm = sst - full.sse;
  const dfm = p - 1;
  const Fm = ssm / dfm / mse;

  const tc = qt(1 - (1 - confidence) / 2, dfe);
  const coefs: GlmCoef[] = cols.map((c, j) => {
    const se = Math.sqrt(full.inv[j][j] * mse);
    const est = full.beta[j];
    return { name: c.name, estimate: est, se, t: est / se, p: tTwoTailed(est / se, dfe), ci: [est - tc * se, est + tc * se] };
  });

  const covMeans = covariates.map((c) => ({ name: c.name, mean: c.values.reduce((s, v) => s + v, 0) / n }));
  const est = (L: number[]) => {
    const m = L.reduce((s, v, j) => s + v * full.beta[j], 0);
    const v = L.reduce((s, a, i) => s + a * L.reduce((u, b, j) => u + b * full.inv[i][j], 0), 0) * mse;
    return { m, se: Math.sqrt(Math.max(v, 0)) };
  };
  /** Contrast row for one level of factor fa: other factors averaged with equal weights, covariates at their means. */
  const rowFor = (fa: number, level: number) => {
    const L = new Array<number>(p).fill(0);
    L[0] = 1;
    const code = sumCode(level, F[fa].k);
    factorCols[fa].forEach((j, q) => (L[j] = code[q]));
    covCols.forEach((j, q) => (L[j] = covMeans[q].mean));
    // Factor × factor: the other factor's codes average to 0 over its levels.
    for (const it of inters)
      if (it.kind === 'fc' && it.a === fa) it.cols.forEach((j, q) => (L[j] = code[q] * covMeans[it.b].mean));
    return L;
  };
  const lsmeans = F.map((f, fa) => {
    const rows = f.levels.map((_, l) => rowFor(fa, l));
    const means: LsMean[] = rows.map((L, l) => {
      const e = est(L);
      return { level: f.levels[l], mean: e.m, se: e.se, ci: [e.m - tc * e.se, e.m + tc * e.se], n: f.codes.filter((c) => c === l).length };
    });
    const diffs: LsDiff[] = [];
    const qc = qtukey(confidence, f.k, dfe) / Math.SQRT2;
    for (let a = 0; a < f.k; a++)
      for (let b = a + 1; b < f.k; b++) {
        const L = rows[a].map((v, j) => v - rows[b][j]);
        const e = est(L);
        const t = e.m / e.se;
        const pv = f.k === 2 ? tTwoTailed(t, dfe) : 1 - ptukey(Math.abs(t) * Math.SQRT2, f.k, dfe);
        const crit = f.k === 2 ? tc : qc;
        diffs.push({ a: f.levels[a], b: f.levels[b], diff: e.m, se: e.se, t, p: Math.min(1, Math.max(0, pv)), ci: [e.m - crit * e.se, e.m + crit * e.se] });
      }
    return { factor: f.name, means, diffs };
  });

  return {
    n,
    terms,
    model: { ss: ssm, df: dfm, F: Fm, p: fUpper(Fm, dfm, dfe) },
    residual: { ss: full.sse, df: dfe, ms: mse },
    total: { ss: sst, df: n - 1 },
    rSquared: ssm / sst,
    adjRSquared: 1 - (full.sse / dfe) / (sst / (n - 1)),
    rmse: Math.sqrt(mse),
    coefs,
    lsmeans,
    covMeans,
  };
}
