import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { coxRegression } from '../src/stats/cox';

const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('Cox proportional hazards', () => {
  it('matches statsmodels PHReg with Breslow ties', () => {
    const C = ref.cox;
    const r = coxRegression(C.time, C.event, C.x, ['group', 'age']);
    r.coefs.forEach((c, k) => {
      close(c.beta, C.beta[k]);
      close(c.se, C.se[k]);
      close(c.p, C.p[k], 1e-5);
    });
    close(r.logLik, C.llf, 1e-9);
  });
});
