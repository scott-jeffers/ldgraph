/**
 * Multiple linear regression (ordinary least squares) and binary logistic regression
 * (maximum likelihood by iteratively reweighted least squares / Newton-Raphson).
 * Draper & Smith, Applied Regression Analysis, 3rd ed. (1998); Hosmer, Lemeshow &
 * Sturdivant, Applied Logistic Regression, 3rd ed. (2013).
 */
import { chiSqUpper, fUpper, pnorm, qnorm, qt, tTwoTailed } from './distributions';
import { invert } from './linalg';

export interface Coef {
  name: string;
  estimate: number;
  se: number;
  ci: [number, number];
  stat: number;
  p: number;
  /** Variance inflation factor (multiple regression predictors only). */
  vif?: number;
}

export interface MultipleRegression {
  n: number;
  coefs: Coef[];
  rSquared: number;
  adjRSquared: number;
  syx: number;
  F: number;
  dfn: number;
  dfd: number;
  p: number;
  sse: number;
  aicc: number;
}

const xtx = (X: number[][]) => X[0].map((_, a) => X[0].map((_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));

function fitOLS(X: number[][], y: number[]) {
  const inv = invert(xtx(X));
  if (!inv) throw new Error('The predictors are collinear: one is an exact combination of the others.');
  const Xty = X[0].map((_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
  const sse = y.reduce((s, v, i) => s + (v - X[i].reduce((t, x, j) => t + x * beta[j], 0)) ** 2, 0);
  return { beta, sse, inv };
}

/** y on predictors (columns of x), with an intercept. */
export function multipleRegression(y: number[], x: number[][], names: string[], confidence = 0.95): MultipleRegression {
  const n = y.length;
  const k = names.length;
  if (n < k + 2) throw new Error(`Multiple regression with ${k} predictor${k > 1 ? 's' : ''} needs at least ${k + 2} complete rows.`);
  const X = x.map((r) => [1, ...r]);
  const { beta, sse, inv } = fitOLS(X, y);
  const dfd = n - k - 1;
  const mse = sse / dfd;
  const my = y.reduce((s, v) => s + v, 0) / n;
  const sst = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const tq = qt(1 - (1 - confidence) / 2, dfd);
  const vif = (j: number) => {
    if (k < 2) return 1;
    const yj = x.map((r) => r[j]);
    const others = x.map((r) => [1, ...r.filter((_, c) => c !== j)]);
    const m = yj.reduce((s, v) => s + v, 0) / n;
    const st = yj.reduce((s, v) => s + (v - m) ** 2, 0);
    const r2 = 1 - fitOLS(others, yj).sse / st;
    return 1 / (1 - r2);
  };
  const coefs = beta.map((b, j) => {
    const se = Math.sqrt(inv[j][j] * mse);
    const t = b / se;
    return { name: j === 0 ? 'Intercept' : names[j - 1], estimate: b, se, ci: [b - tq * se, b + tq * se] as [number, number], stat: t, p: tTwoTailed(t, dfd), vif: j === 0 ? undefined : vif(j - 1) };
  });
  const r2 = 1 - sse / sst;
  const F = (sst - sse) / k / mse;
  const K = k + 2;
  return {
    n,
    coefs,
    rSquared: r2,
    adjRSquared: 1 - (1 - r2) * (n - 1) / dfd,
    syx: Math.sqrt(mse),
    F,
    dfn: k,
    dfd,
    p: fUpper(F, k, dfd),
    sse,
    aicc: n * Math.log(sse / n) + 2 * K + (2 * K * (K + 1)) / (n - K - 1),
  };
}

export interface LogisticRegression {
  n: number;
  events: number;
  coefs: (Coef & { oddsRatio: number; orCI: [number, number] })[];
  logLik: number;
  logLikNull: number;
  lrChi2: number;
  lrDf: number;
  lrP: number;
  mcfaddenR2: number;
  tjurR2: number;
  aic: number;
  iterations: number;
}

/** y is 0 or 1. Wald z tests and CIs; likelihood-ratio test of the whole model. */
export function logisticRegression(y: number[], x: number[][], names: string[], confidence = 0.95): LogisticRegression {
  const n = y.length;
  const k = names.length;
  if (y.some((v) => v !== 0 && v !== 1)) throw new Error('The outcome must be coded 0 or 1.');
  const events = y.filter((v) => v === 1).length;
  if (!events || events === n) throw new Error('The outcome needs both 0s and 1s.');
  if (n < k + 2) throw new Error('Not enough complete rows for this many predictors.');
  const X = x.map((r) => [1, ...r]);
  const p = k + 1;
  const beta = new Array<number>(p).fill(0);
  beta[0] = Math.log(events / (n - events));
  const mu = (b: number[]) => X.map((r) => 1 / (1 + Math.exp(-r.reduce((s, v, j) => s + v * b[j], 0))));
  const ll = (m: number[]) => y.reduce((s, v, i) => s + (v ? Math.log(m[i]) : Math.log(1 - m[i])), 0);
  let it = 0;
  let info: number[][] | null = null;
  for (; it < 100; it++) {
    const m = mu(beta);
    const g = beta.map((_, a) => X.reduce((s, r, i) => s + r[a] * (y[i] - m[i]), 0));
    const H = beta.map((_, a) => beta.map((_, b) => X.reduce((s, r, i) => s + r[a] * r[b] * m[i] * (1 - m[i]), 0)));
    info = invert(H);
    if (!info) throw new Error('The model could not be fit: the predictors are collinear.');
    const step = info.map((r) => r.reduce((s, v, j) => s + v * g[j], 0));
    for (let j = 0; j < p; j++) beta[j] += step[j];
    if (Math.max(...step.map(Math.abs)) < 1e-10) break;
    if (beta.some((b) => !Number.isFinite(b) || Math.abs(b) > 50))
      throw new Error('The fit did not converge: a predictor separates the outcomes perfectly.');
  }
  const m = mu(beta);
  const H = beta.map((_, a) => beta.map((_, b) => X.reduce((s, r, i) => s + r[a] * r[b] * m[i] * (1 - m[i]), 0)));
  info = invert(H)!;
  const z = qnorm(1 - (1 - confidence) / 2);
  const coefs = beta.map((b, j) => {
    const se = Math.sqrt(info![j][j]);
    const stat = b / se;
    const ci: [number, number] = [b - z * se, b + z * se];
    return {
      name: j === 0 ? 'Intercept' : names[j - 1],
      estimate: b,
      se,
      ci,
      stat,
      p: 2 * (1 - pnorm(Math.abs(stat))),
      oddsRatio: Math.exp(b),
      orCI: [Math.exp(ci[0]), Math.exp(ci[1])] as [number, number],
    };
  });
  const logLik = ll(m);
  const p0 = events / n;
  const logLikNull = events * Math.log(p0) + (n - events) * Math.log(1 - p0);
  const lrChi2 = 2 * (logLik - logLikNull);
  const m1 = m.filter((_, i) => y[i] === 1);
  const m0 = m.filter((_, i) => y[i] === 0);
  const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  return {
    n,
    events,
    coefs,
    logLik,
    logLikNull,
    lrChi2,
    lrDf: k,
    lrP: chiSqUpper(lrChi2, k),
    mcfaddenR2: 1 - logLik / logLikNull,
    tjurR2: avg(m1) - avg(m0),
    aic: -2 * logLik + 2 * p,
    iterations: it + 1,
  };
}
