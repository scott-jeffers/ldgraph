import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { logisticRegression, multipleRegression } from '../src/stats/multireg';

const close = (a: number, b: number, tol = 1e-7) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('multiple linear regression', () => {
  it('matches statsmodels OLS', () => {
    const M = ref.multireg;
    const r = multipleRegression(M.y, M.x, ['A', 'B', 'C']);
    r.coefs.forEach((c, j) => {
      close(c.estimate, M.beta[j]);
      close(c.se, M.se[j]);
      close(c.p, M.p[j], 1e-6);
      close(c.ci[0], M.ciLow[j]);
      if (j) close(c.vif!, M.vif[j - 1]);
    });
    close(r.rSquared, M.r2);
    close(r.adjRSquared, M.adjR2);
    close(r.F, M.F);
    close(r.p, M.Fp, 1e-6);
  });
});

describe('logistic regression', () => {
  it('matches statsmodels Logit', () => {
    const L = ref.logistic;
    const r = logisticRegression(L.y, L.x, ['A', 'B']);
    r.coefs.forEach((c, j) => {
      close(c.estimate, L.beta[j], 1e-6);
      close(c.se, L.se[j], 1e-6);
      close(c.p, L.p[j], 1e-5);
    });
    close(r.logLik, L.llf);
    close(r.logLikNull, L.llnull);
    close(r.lrChi2, L.lr, 1e-6);
    close(r.mcfaddenR2, L.r2, 1e-6);
    close(r.aic, L.aic);
  });
});
