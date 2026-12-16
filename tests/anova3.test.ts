import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { threeWayAnova } from '../src/stats/anova3';

const close = (a: number, b: number, tol = 1e-8) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('three-way ANOVA', () => {
  it('matches statsmodels Type III sums of squares (unbalanced)', () => {
    const R = ref.anova3;
    const r = threeWayAnova(R.cells);
    r.terms.forEach((t, i) => close(t.ss, R.ss[i]));
    r.terms.slice(0, 7).forEach((t, i) => {
      close(t.F!, R.F[i]);
      close(t.p!, R.p[i], 1e-6);
    });
  });
});
