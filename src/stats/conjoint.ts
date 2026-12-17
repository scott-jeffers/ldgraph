/**
 * Conjoint analysis. Ratings-based (full profile): ordinary least squares of the rating on the
 * attributes, text attributes effects-coded so each attribute's part-worths sum to zero (Green &
 * Srinivasan 1978, J Consumer Res 5:103). Choice-based: the conditional (multinomial) logit model
 * of McFadden (1974, in Zarembka (ed), Frontiers in Econometrics), fitted by Newton-Raphson, with
 * standard errors from the inverse information matrix and a likelihood-ratio test against equal
 * choice. Attribute importance is the range of its part-worths as a share of the sum of ranges;
 * numeric attributes enter linearly, and their range is |coefficient| × the range of the values.
 */
import { chiSqUpper, fUpper, tTwoTailed } from './distributions';
import { invert, ols } from './linalg';

export interface Attribute {
  name: string;
  /** Text levels, or null for a numeric attribute. */
  levels: string[] | null;
  /** Per row: level index (text) or value (numeric). */
  values: number[];
}

export interface Term {
  attribute: string;
  level: string;
  estimate: number;
  se: number | null;
  p: number | null;
}

export interface ConjointResult {
  kind: 'ratings' | 'choice';
  terms: Term[];
  intercept?: number;
  importance: { attribute: string; range: number; share: number }[];
  /** Ratings: R², adjusted R², F test. Choice: log-likelihood, LR chi-square, McFadden pseudo R². */
  fit: Record<string, number>;
  n: number;
}

/** Effects-coded design columns: levels 1..k−1 against the last level (coded −1). */
function design(attrs: Attribute[], n: number) {
  const cols: number[][] = [];
  const names: { attr: number; level: number }[] = [];
  attrs.forEach((a, ai) => {
    if (!a.levels) {
      cols.push(a.values.slice(0, n));
      names.push({ attr: ai, level: -1 });
      return;
    }
    const k = a.levels.length;
    if (k < 2) throw new Error(`${a.name} has only one level.`);
    for (let l = 0; l < k - 1; l++) {
      cols.push(a.values.map((v) => (v === l ? 1 : v === k - 1 ? -1 : 0)));
      names.push({ attr: ai, level: l });
    }
  });
  return { cols, names };
}

function partWorths(attrs: Attribute[], names: { attr: number; level: number }[], beta: number[], se: (number | null)[], p: (number | null)[], cov: number[][] | null) {
  const terms: Term[] = [];
  const importance: { attribute: string; range: number; share: number }[] = [];
  attrs.forEach((a, ai) => {
    const idx = names.map((nm, j) => (nm.attr === ai ? j : -1)).filter((j) => j >= 0);
    if (!a.levels) {
      const j = idx[0];
      terms.push({ attribute: a.name, level: 'per unit (linear)', estimate: beta[j], se: se[j], p: p[j] });
      const lo = Math.min(...a.values);
      const hi = Math.max(...a.values);
      importance.push({ attribute: a.name, range: Math.abs(beta[j]) * (hi - lo), share: 0 });
      return;
    }
    const pw = idx.map((j) => beta[j]);
    const last = -pw.reduce((s, v) => s + v, 0);
    // SE of the last level: sqrt(1ᵀ Σ 1) over this attribute's columns.
    let seLast: number | null = null;
    if (cov) {
      let v = 0;
      for (const i of idx) for (const j of idx) v += cov[i][j];
      seLast = Math.sqrt(Math.max(v, 0));
    }
    a.levels.forEach((lv, l) =>
      terms.push(
        l < a.levels!.length - 1
          ? { attribute: a.name, level: lv, estimate: pw[l], se: se[idx[l]], p: p[idx[l]] }
          : { attribute: a.name, level: lv, estimate: last, se: seLast, p: null },
      ),
    );
    const all = [...pw, last];
    importance.push({ attribute: a.name, range: Math.max(...all) - Math.min(...all), share: 0 });
  });
  const tot = importance.reduce((s, x) => s + x.range, 0);
  importance.forEach((x) => (x.share = tot > 0 ? x.range / tot : 0));
  return { terms, importance };
}

export function ratingsConjoint(attrs: Attribute[], rating: number[]): ConjointResult {
  const n = rating.length;
  const { cols, names } = design(attrs, n);
  const k = cols.length;
  if (n <= k + 1) throw new Error(`There are ${n} rated profiles for ${k + 1} parameters: you need more profiles.`);
  const X = rating.map((_, i) => [1, ...cols.map((c) => c[i])]);
  const { beta, sse } = ols(X, rating);
  const df = n - k - 1;
  const s2 = sse / df;
  const XtX = Array.from({ length: k + 1 }, (_, a) => Array.from({ length: k + 1 }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(XtX);
  if (!inv) throw new Error('The profiles do not separate the attributes: some levels always appear together.');
  const cov = inv.map((r) => r.map((v) => v * s2));
  const se = beta.map((_, i) => Math.sqrt(cov[i][i]));
  const p = beta.map((b, i) => tTwoTailed(b / se[i], df));
  const m = rating.reduce((a, b) => a + b, 0) / n;
  const sst = rating.reduce((s, v) => s + (v - m) ** 2, 0);
  const r2 = 1 - sse / sst;
  const F = (sst - sse) / k / s2;
  const pw = partWorths(attrs, names, beta.slice(1), se.slice(1), p.slice(1), cov.slice(1).map((r) => r.slice(1)));
  return { kind: 'ratings', intercept: beta[0], ...pw, fit: { r2, adjR2: 1 - (1 - r2) * ((n - 1) / df), F, df1: k, df2: df, p: fUpper(F, k, df), rmse: Math.sqrt(s2) }, n };
}

/** set[row]: the choice set each row (alternative) belongs to; chosen[row]: 1 for the picked one. */
export function choiceConjoint(attrs: Attribute[], set: number[], chosen: number[]): ConjointResult {
  const n = set.length;
  const { cols, names } = design(attrs, n);
  const k = cols.length;
  const sets = new Map<number, number[]>();
  set.forEach((s, i) => (sets.has(s) ? sets.get(s)!.push(i) : sets.set(s, [i])));
  for (const [s, rows] of sets) {
    const c = rows.filter((i) => chosen[i] === 1).length;
    if (c !== 1) throw new Error(`Choice set ${s} has ${c} chosen alternatives; each set needs exactly one.`);
  }
  const x = (i: number) => cols.map((c) => c[i]);
  let beta = new Array<number>(k).fill(0);
  const ll = (b: number[]) => {
    let s = 0;
    for (const rows of sets.values()) {
      const u = rows.map((i) => x(i).reduce((a, v, j) => a + v * b[j], 0));
      const mx = Math.max(...u);
      const lse = mx + Math.log(u.reduce((a, v) => a + Math.exp(v - mx), 0));
      s += u[rows.findIndex((i) => chosen[i] === 1)] - lse;
    }
    return s;
  };
  let H: number[][] = [];
  let cur = ll(beta);
  const ll0 = cur;
  for (let it = 0; it < 100; it++) {
    const g = new Array<number>(k).fill(0);
    H = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    for (const rows of sets.values()) {
      const xs = rows.map(x);
      const u = xs.map((xi) => xi.reduce((a, v, j) => a + v * beta[j], 0));
      const mx = Math.max(...u);
      const e = u.map((v) => Math.exp(v - mx));
      const tot = e.reduce((a, b) => a + b, 0);
      const pr = e.map((v) => v / tot);
      const xbar = Array.from({ length: k }, (_, j) => xs.reduce((s, xi, r) => s + pr[r] * xi[j], 0));
      const c = rows.findIndex((i) => chosen[i] === 1);
      for (let j = 0; j < k; j++) g[j] += xs[c][j] - xbar[j];
      xs.forEach((xi, r) => {
        for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) H[a][b] += pr[r] * (xi[a] - xbar[a]) * (xi[b] - xbar[b]);
      });
    }
    const step = invert(H);
    if (!step) throw new Error('The design does not identify every part-worth: some levels never compete with each other.');
    const d = step.map((r) => r.reduce((s, v, j) => s + v * g[j], 0));
    let t = 1;
    let next = beta.map((b, j) => b + t * d[j]);
    let nl = ll(next);
    while (nl < cur - 1e-12 && t > 1e-6) {
      t /= 2;
      next = beta.map((b, j) => b + t * d[j]);
      nl = ll(next);
    }
    beta = next;
    const done = Math.abs(nl - cur) < 1e-12;
    cur = nl;
    if (done) break;
  }
  const cov = invert(H)!;
  const se = beta.map((_, i) => Math.sqrt(cov[i][i]));
  const z = beta.map((b, i) => b / se[i]);
  const p = z.map((v) => chiSqUpper(v * v, 1));
  const pw = partWorths(attrs, names, beta, se, p, cov);
  const lr = 2 * (cur - ll0);
  return { kind: 'choice', ...pw, fit: { logLik: cur, logLik0: ll0, lr, df: k, p: chiSqUpper(lr, k), pseudoR2: 1 - cur / ll0, sets: sets.size }, n };
}
