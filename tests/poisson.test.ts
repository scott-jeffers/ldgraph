import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { countRegression } from '../src/stats/poisson';

const D = (ref as any).count_data;
const X = D.x1.map((v: number, i: number) => [v, D.x2[i]]);
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

for (const name of ['plain', 'exposure'] as const) {
  const R = (ref as any).count[name];
  const exposure = name === 'exposure' ? D.exposure : undefined;
  describe(`count regression (${name}) matches statsmodels`, () => {
    it('Poisson GLM', () => {
      const r = countRegression(D.y, X, ['x1', 'x2'], 'poisson', exposure);
      r.coefs.forEach((c, j) => {
        close(c.estimate, R.beta[j]);
        close(c.se, R.se[j], 1e-5);
        close(c.p, R.p[j], 1e-5);
      });
      close(r.logLik, R.llf);
      close(r.logLikNull, R.llnull);
      close(r.deviance, R.deviance);
      close(r.pearson, R.pearson);
      close(r.aic, R.aic);
    });
    it('quasi-Poisson scales SEs by Pearson X2/df', () => {
      const r = countRegression(D.y, X, ['x1', 'x2'], 'quasi', exposure);
      close(r.dispersion, R.scale);
      r.coefs.forEach((c, j) => {
        close(c.se, R.quasi_se[j], 1e-5);
        close(c.p, R.quasi_p[j], 1e-5);
      });
    });
    it('negative binomial (NB2)', () => {
      const r = countRegression(D.y, X, ['x1', 'x2'], 'negbin', exposure);
      close(r.alpha!, R.nb_alpha, 1e-5);
      close(r.alphaSE!, R.nb_alpha_se, 1e-4);
      r.coefs.forEach((c, j) => {
        close(c.estimate, R.nb_beta[j], 1e-5);
        close(c.se, R.nb_se[j], 1e-4);
      });
      close(r.logLik, R.nb_llf, 1e-8);
      close(r.logLikNull, R.nb_llnull, 1e-7);
      close(r.aic, R.nb_aic, 1e-7);
      expect(r.overdispP!).toBeLessThan(0.001);
    });
  });
}

describe('count regression input checks', () => {
  it('rejects non-counts and bad exposure', () => {
    expect(() => countRegression([1.5, 2, 3, 4], [[1], [2], [3], [4]], ['x'])).toThrow(/counts/);
    expect(() => countRegression([1, 2, 3, 4], [[1], [2], [3], [4]], ['x'], 'poisson', [1, 0, 1, 1])).toThrow(/exposure/);
    expect(() => countRegression([0, 0, 0, 0], [[1], [2], [3], [4]], ['x'])).toThrow(/zero/);
  });
  it('rate ratio is exp(beta)', () => {
    const r = countRegression(D.y, X, ['x1', 'x2']);
    expect(r.coefs[2].rateRatio).toBeCloseTo(Math.exp(r.coefs[2].estimate), 12);
  });
});
