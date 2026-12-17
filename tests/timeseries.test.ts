import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { acf, acfLimits, arModel, decompose, ljungBox, pacf } from '../src/stats/timeseries';
import { crowAmsaa } from '../src/stats/reliability';

const R = (ref as unknown as { timeseries: Record<string, any>; growth: Record<string, any> });
const S = R.timeseries;
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

describe('time series, vs statsmodels (Wolfer sunspots)', () => {
  const x = S.sunspots as number[];
  it('ACF with Bartlett limits, PACF (Yule-Walker adjusted) and Ljung-Box', () => {
    const r = acf(x, 20);
    S.acf.forEach((v: number, k: number) => close(r[k], v, 1e-10));
    const lim = acfLimits(r, x.length);
    S.acf_half.forEach((v: number, k: number) => k > 0 && close(lim[k], v, 1e-8));
    const p = pacf(x, 20);
    S.pacf.forEach((v: number, k: number) => close(p[k], v, 1e-9));
    const lb = ljungBox(x, 10);
    close(lb.Q, S.ljung[0][0], 1e-9);
    close(Math.log(lb.p), Math.log(S.ljung[0][1]), 1e-6);
  });
  it('chooses the AR order by AIC and forecasts with 95% intervals', () => {
    const m = arModel(x, undefined, 12, 5);
    expect(m.p).toBe(S.ar.p);
    S.ar.params.forEach((v: number, i: number) => close(m.params[i], v, 1e-8));
    S.ar.bse.forEach((v: number, i: number) => close(m.se[i], v, 1e-7));
    close(m.sigma2, S.ar.sigma2, 1e-9);
    S.ar.fc.forEach((v: number, h: number) => close(m.forecast[h].mean, v, 1e-8));
    S.ar.fc_ci.forEach(([lo, hi]: number[], h: number) => {
      close(m.forecast[h].lower, lo, 1e-7);
      close(m.forecast[h].upper, hi, 1e-7);
    });
    const m3 = arModel(x, 3, undefined, 6);
    S.ar3.fc_ci.forEach(([lo, hi]: number[], h: number) => {
      close(m3.forecast[h].lower, lo, 1e-7);
      close(m3.forecast[h].upper, hi, 1e-7);
    });
  });
  it('decomposes an additive seasonal series (even and odd periods)', () => {
    const d = decompose(S.decomp.y, 12);
    S.decomp.trend.forEach((v: number | null, t: number) => (v == null ? expect(d.trend[t]).toBeNull() : close(d.trend[t]!, v, 1e-10)));
    S.decomp.seasonal12.forEach((v: number, i: number) => close(d.seasonal[i], v, 1e-10));
    const d5 = decompose(S.decomp.y.slice(0, 40), 5);
    S.decomp.seasonal5.forEach((v: number, i: number) => close(d5.seasonal[i], v, 1e-10));
    close(d5.trend[2]!, S.decomp.trend5_2, 1e-10);
  });
});

describe('reliability growth (Crow-AMSAA)', () => {
  const G = R.growth;
  for (const kind of ['time', 'failure'] as const) {
    it(`${kind}-truncated estimates, bounds and trend test`, () => {
      const r = crowAmsaa(G.times, kind === 'time' ? 600 : undefined);
      const e = G[kind];
      close(r.beta, e.beta, 1e-10);
      close(r.lambda, e.lambda, 1e-10);
      close(r.betaCI[0], e.ci[0], 1e-6);
      close(r.betaCI[1], e.ci[1], 1e-6);
      close(r.trend.p, e.p, 1e-6);
      close(r.mtbfInstant, e.mtbf, 1e-9);
    });
  }
});
