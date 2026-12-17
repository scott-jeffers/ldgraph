/**
 * Regression for counts: Poisson, quasi-Poisson and negative binomial (NB2) with a log link.
 *
 * Methods: McCullagh P, Nelder JA. Generalized Linear Models, 2nd ed. Chapman & Hall, 1989
 * (iteratively reweighted least squares, deviance, Pearson chi-square and the dispersion
 * estimate X²/(n − p) used to scale quasi-Poisson standard errors, sections 2.5 and 6.2).
 * Negative binomial with variance μ + αμ²: Cameron AC, Trivedi PK. Regression Analysis of
 * Count Data, 2nd ed. Cambridge, 2013, section 3.3 (maximum likelihood for β and α together;
 * standard errors from the inverse of the observed information). The test of α = 0 sits on
 * the edge of the parameter space, so its P value is half the χ²(1) tail (Self SG, Liang KY.
 * J Am Stat Assoc 1987;82:605-10).
 */
import { chiSqUpper, lgamma, pnorm, qnorm } from './distributions';
import { digamma } from './distfit';
import { invert } from './linalg';

export type CountModel = 'poisson' | 'quasi' | 'negbin';

export interface CountCoef {
  name: string;
  estimate: number;
  se: number;
  z: number;
  p: number;
  ci: [number, number];
  rateRatio: number;
  rrCI: [number, number];
}

export interface CountRegression {
  model: CountModel;
  n: number;
  total: number;
  coefs: CountCoef[];
  logLik: number;
  logLikNull: number;
  lrChi2: number;
  lrDf: number;
  lrP: number;
  deviance: number;
  pearson: number;
  dfResid: number;
  /** Pearson χ² / residual df; near 1 when the Poisson variance is right. */
  dispersion: number;
  /** Deviance goodness-of-fit test (Poisson only): a small P means more spread than Poisson allows. */
  devianceP: number;
  aic: number;
  /** Negative binomial only. */
  alpha?: number;
  alphaSE?: number;
  /** LR test of the negative binomial against Poisson (α = 0), boundary-corrected. */
  overdispChi2?: number;
  overdispP?: number;
  fitted: number[];
}

const dot = (r: number[], b: number[]) => r.reduce((s, v, j) => s + v * b[j], 0);

/** Newton (Fisher scoring) for β with α fixed; α = 0 is Poisson. */
function fitBeta(y: number[], X: number[][], off: number[], alpha: number, start: number[]) {
  const p = start.length;
  const beta = start.slice();
  let info: number[][] | null = null;
  for (let it = 0; it < 200; it++) {
    const mu = X.map((r, i) => Math.exp(dot(r, beta) + off[i]));
    const w = mu.map((m) => m / (1 + alpha * m));
    const g = beta.map((_, a) => X.reduce((s, r, i) => s + (r[a] * (y[i] - mu[i])) / (1 + alpha * mu[i]), 0));
    const H = beta.map((_, a) => beta.map((_, b) => X.reduce((s, r, i) => s + r[a] * r[b] * w[i], 0)));
    info = invert(H);
    if (!info) throw new Error('The model could not be fit: the predictors are collinear.');
    const step = info.map((r) => dot(r, g));
    // Halve steps that overshoot (very large counts or poor starts).
    let scale = 1;
    while (scale > 1e-6 && step.some((s, j) => !Number.isFinite(beta[j] + scale * s) || Math.abs(beta[j] + scale * s) > 60)) scale /= 2;
    for (let j = 0; j < p; j++) beta[j] += scale * step[j];
    if (Math.max(...step.map(Math.abs)) < 1e-11) break;
    if (beta.some((b) => !Number.isFinite(b) || Math.abs(b) > 50))
      throw new Error('The fit did not converge: a predictor separates zero counts from the rest.');
  }
  return beta;
}

function llPoisson(y: number[], mu: number[]) {
  return y.reduce((s, v, i) => s + v * Math.log(mu[i]) - mu[i] - lgamma(v + 1), 0);
}

function llNB(y: number[], mu: number[], a: number) {
  const r = 1 / a;
  return y.reduce((s, v, i) => s + lgamma(v + r) - lgamma(r) - lgamma(v + 1) - r * Math.log(1 + a * mu[i]) + v * Math.log((a * mu[i]) / (1 + a * mu[i])), 0);
}

/** Score of the NB2 log likelihood in (β, α). */
function scoreNB(y: number[], X: number[][], off: number[], theta: number[]) {
  const p = theta.length - 1;
  const b = theta.slice(0, p);
  const a = theta[p];
  const mu = X.map((r, i) => Math.exp(dot(r, b) + off[i]));
  const g = b.map((_, j) => X.reduce((s, r, i) => s + (r[j] * (y[i] - mu[i])) / (1 + a * mu[i]), 0));
  const r = 1 / a;
  let ga = 0;
  for (let i = 0; i < y.length; i++) {
    ga += r * r * (digamma(r) - digamma(y[i] + r) + Math.log(1 + a * mu[i])) + (y[i] - mu[i]) / (a * (1 + a * mu[i]));
  }
  return [...g, ga];
}

/** Maximize the NB2 profile likelihood over log α (golden section), β by Newton inside. */
function fitNB(y: number[], X: number[][], off: number[], start: number[]) {
  let beta = start.slice();
  const prof = (la: number) => {
    const a = Math.exp(la);
    beta = fitBeta(y, X, off, a, beta);
    const mu = X.map((r, i) => Math.exp(dot(r, beta) + off[i]));
    return llNB(y, mu, a);
  };
  // Bracket: scan a coarse grid, then golden-section around the best point.
  let best = -Infinity;
  let bestLa = 0;
  for (let la = -12; la <= 4; la += 0.5) {
    const v = prof(la);
    if (v > best) {
      best = v;
      bestLa = la;
    }
  }
  let lo = bestLa - 0.5;
  let hi = bestLa + 0.5;
  const gr = (Math.sqrt(5) - 1) / 2;
  let c = hi - gr * (hi - lo);
  let d = lo + gr * (hi - lo);
  let fc = prof(c);
  let fd = prof(d);
  for (let it = 0; it < 120 && hi - lo > 1e-12; it++) {
    if (fc > fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - gr * (hi - lo);
      fc = prof(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + gr * (hi - lo);
      fd = prof(d);
    }
  }
  const la = (lo + hi) / 2;
  const ll = prof(la);
  return { alpha: Math.exp(la), beta: beta.slice(), ll };
}

/** Observed information in (β, α) by central differences of the analytic score. */
function observedInfoNB(y: number[], X: number[][], off: number[], theta: number[]) {
  const k = theta.length;
  const H: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let j = 0; j < k; j++) {
    const h = 1e-5 * Math.max(Math.abs(theta[j]), 1e-2);
    const tp = theta.slice();
    const tm = theta.slice();
    tp[j] += h;
    tm[j] -= h;
    const gp = scoreNB(y, X, off, tp);
    const gm = scoreNB(y, X, off, tm);
    for (let i = 0; i < k; i++) H[i][j] = -(gp[i] - gm[i]) / (2 * h);
  }
  for (let i = 0; i < k; i++) for (let j = 0; j < i; j++) H[i][j] = H[j][i] = (H[i][j] + H[j][i]) / 2;
  return H;
}

/**
 * y: counts (whole numbers ≥ 0). x: predictors by row. exposure: optional time, area or
 * volume each count was taken over (its log is the offset), so rate ratios are per unit.
 */
export function countRegression(
  y: number[],
  x: number[][],
  names: string[],
  model: CountModel = 'poisson',
  exposure?: number[],
  confidence = 0.95,
): CountRegression {
  const n = y.length;
  const k = names.length;
  if (y.some((v) => v < 0 || Math.abs(v - Math.round(v)) > 1e-9)) throw new Error('The outcome must be counts: whole numbers, zero or more.');
  if (exposure && exposure.some((e) => !(e > 0))) throw new Error('Every exposure must be greater than zero.');
  const total = y.reduce((s, v) => s + v, 0);
  if (!total) throw new Error('Every count is zero, so there is nothing to model.');
  const p = k + 1;
  if (n < p + 1) throw new Error('Not enough complete rows for this many predictors.');
  const off = exposure ? exposure.map(Math.log) : new Array<number>(n).fill(0);
  const X = x.map((r) => [1, ...r]);
  const expTotal = off.reduce((s, o) => s + Math.exp(o), 0);
  const b0 = Math.log(total / expTotal);
  const start = [b0, ...new Array<number>(k).fill(0)];

  const betaP = fitBeta(y, X, off, 0, start);
  const muP = X.map((r, i) => Math.exp(dot(r, betaP) + off[i]));
  const llP = llPoisson(y, muP);
  const muNullP = off.map((o) => Math.exp(b0 + o));
  const llNullP = llPoisson(y, muNullP);
  const dfResid = n - p;
  const pearsonP = y.reduce((s, v, i) => s + (v - muP[i]) ** 2 / muP[i], 0);
  const devP = 2 * y.reduce((s, v, i) => s + (v > 0 ? v * Math.log(v / muP[i]) : 0) - (v - muP[i]), 0);
  const z = qnorm(1 - (1 - confidence) / 2);

  const build = (beta: number[], cov: number[][], scale: number) =>
    beta.map((b, j) => {
      const se = Math.sqrt(cov[j][j] * scale);
      const st = b / se;
      const ci: [number, number] = [b - z * se, b + z * se];
      return {
        name: j === 0 ? 'Intercept' : names[j - 1],
        estimate: b,
        se,
        z: st,
        p: 2 * (1 - pnorm(Math.abs(st))),
        ci,
        rateRatio: Math.exp(b),
        rrCI: [Math.exp(ci[0]), Math.exp(ci[1])] as [number, number],
      };
    });

  if (model !== 'negbin') {
    const W = muP;
    const H = betaP.map((_, a) => betaP.map((_, b) => X.reduce((s, r, i) => s + r[a] * r[b] * W[i], 0)));
    const cov = invert(H)!;
    const disp = pearsonP / dfResid;
    const scale = model === 'quasi' ? disp : 1;
    const lr = 2 * (llP - llNullP);
    return {
      model,
      n,
      total,
      coefs: build(betaP, cov, scale),
      logLik: llP,
      logLikNull: llNullP,
      lrChi2: lr / scale,
      lrDf: k,
      lrP: chiSqUpper(lr / scale, k),
      deviance: devP,
      pearson: pearsonP,
      dfResid,
      dispersion: disp,
      devianceP: chiSqUpper(devP, dfResid),
      aic: -2 * llP + 2 * p,
      fitted: muP,
    };
  }

  const nb = fitNB(y, X, off, betaP);
  const nbNull = fitNB(
    y,
    X.map(() => [1]),
    off,
    [b0],
  );
  const theta = [...nb.beta, nb.alpha];
  const info = observedInfoNB(y, X, off, theta);
  const cov = invert(info);
  if (!cov) throw new Error('The negative binomial fit is unstable: try fewer predictors.');
  const mu = X.map((r, i) => Math.exp(dot(r, nb.beta) + off[i]));
  const a = nb.alpha;
  const pearson = y.reduce((s, v, i) => s + (v - mu[i]) ** 2 / (mu[i] + a * mu[i] * mu[i]), 0);
  const dev =
    2 *
    y.reduce((s, v, i) => s + (v > 0 ? v * Math.log(v / mu[i]) : 0) - (v + 1 / a) * Math.log((1 + a * v) / (1 + a * mu[i])), 0);
  const lr = 2 * (nb.ll - nbNull.ll);
  const od = Math.max(0, 2 * (nb.ll - llP));
  return {
    model,
    n,
    total,
    coefs: build(nb.beta, cov, 1),
    logLik: nb.ll,
    logLikNull: nbNull.ll,
    lrChi2: lr,
    lrDf: k,
    lrP: chiSqUpper(lr, k),
    deviance: dev,
    pearson,
    dfResid: n - p - 1,
    dispersion: pearson / (n - p - 1),
    devianceP: NaN,
    aic: -2 * nb.ll + 2 * (p + 1),
    alpha: a,
    alphaSE: Math.sqrt(cov[p][p]),
    overdispChi2: od,
    overdispP: 0.5 * chiSqUpper(od, 1),
    fitted: mu,
  };
}
