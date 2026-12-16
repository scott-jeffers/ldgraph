/**
 * Cox proportional hazards regression (Cox 1972), maximizing the partial likelihood with
 * Breslow's handling of tied event times (Breslow 1974) by Newton-Raphson. Wald tests per
 * coefficient and the likelihood ratio test of the whole model.
 */
import { chiSqUpper, pnorm, qnorm } from './distributions';
import { invert } from './linalg';

export interface CoxResult {
  n: number;
  events: number;
  coefs: { name: string; beta: number; se: number; z: number; p: number; hr: number; hrCI: [number, number] }[];
  logLik: number;
  logLikNull: number;
  lrChi2: number;
  lrDf: number;
  lrP: number;
}

export function coxRegression(time: number[], event: number[], x: number[][], names: string[], confidence = 0.95): CoxResult {
  const n = time.length;
  const p = names.length;
  const events = event.filter((e) => e === 1).length;
  if (event.some((e) => e !== 0 && e !== 1)) throw new Error('The event variable must be 1 (event) or 0 (censored).');
  if (events < 2) throw new Error('Cox regression needs at least two events.');
  // Sort by time, descending, so risk sets accumulate.
  const order = [...time.keys()].sort((a, b) => time[b] - time[a]);
  const T = order.map((i) => time[i]);
  const E = order.map((i) => event[i]);
  const X = order.map((i) => x[i]);
  const evalAt = (beta: number[]) => {
    let ll = 0;
    const g = new Array<number>(p).fill(0);
    const H = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    let S0 = 0;
    const S1 = new Array<number>(p).fill(0);
    const S2 = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    let i = 0;
    while (i < n) {
      // Add everyone with this time to the risk set, then score the events at this time.
      let j = i;
      while (j < n && T[j] === T[i]) {
        const r = Math.exp(X[j].reduce((s, v, k) => s + v * beta[k], 0));
        S0 += r;
        for (let a = 0; a < p; a++) {
          S1[a] += r * X[j][a];
          for (let b = 0; b < p; b++) S2[a][b] += r * X[j][a] * X[j][b];
        }
        j++;
      }
      for (let k = i; k < j; k++) {
        if (!E[k]) continue;
        ll += X[k].reduce((s, v, c) => s + v * beta[c], 0) - Math.log(S0);
        for (let a = 0; a < p; a++) {
          g[a] += X[k][a] - S1[a] / S0;
          for (let b = 0; b < p; b++) H[a][b] += S2[a][b] / S0 - (S1[a] * S1[b]) / (S0 * S0);
        }
      }
      i = j;
    }
    return { ll, g, H };
  };
  const beta = new Array<number>(p).fill(0);
  const llNull = evalAt(beta).ll;
  let cur = evalAt(beta);
  for (let it = 0; it < 100; it++) {
    const inv = invert(cur.H);
    if (!inv) throw new Error('The predictors are collinear.');
    const step = inv.map((r) => r.reduce((s, v, k) => s + v * cur.g[k], 0));
    let scale = 1;
    let next = evalAt(beta.map((b, k) => b + step[k]));
    // Halve the step if the likelihood falls.
    while (next.ll < cur.ll - 1e-12 && scale > 1e-6) {
      scale /= 2;
      next = evalAt(beta.map((b, k) => b + scale * step[k]));
    }
    for (let k = 0; k < p; k++) beta[k] += scale * step[k];
    if (beta.some((b) => Math.abs(b) > 50)) throw new Error('The fit did not converge: a predictor separates the outcomes perfectly.');
    const done = Math.abs(next.ll - cur.ll) < 1e-12 && Math.max(...step.map(Math.abs)) * scale < 1e-9;
    cur = next;
    if (done) break;
  }
  const cov = invert(cur.H)!;
  const zq = qnorm(1 - (1 - confidence) / 2);
  const coefs = beta.map((b, k) => {
    const se = Math.sqrt(cov[k][k]);
    const z = b / se;
    return { name: names[k], beta: b, se, z, p: 2 * (1 - pnorm(Math.abs(z))), hr: Math.exp(b), hrCI: [Math.exp(b - zq * se), Math.exp(b + zq * se)] as [number, number] };
  });
  const lr = 2 * (cur.ll - llNull);
  return { n, events, coefs, logLik: cur.ll, logLikNull: llNull, lrChi2: lr, lrDf: p, lrP: chiSqUpper(lr, p) };
}
