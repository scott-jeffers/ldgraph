import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { tost } from '../src/stats/equivalence';
import { oneWayAnova } from '../src/stats/anova';
import { cmh, cohensKappa, type KappaWeights } from '../src/stats/agreement';
import { fitDistributions, toleranceFactor } from '../src/stats/distfit';

function close(actual: number, expected: number, rel = 1e-7, abs = 1e-10) {
  if (!(Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected)))) throw new Error(`expected ${expected}, got ${actual}`);
}

describe('equivalence (TOST) vs statsmodels', () => {
  for (const c of ref.tost) {
    it(`${c.kind} ${c.low} to ${c.high}`, () => {
      const r = tost(c.a, c.b, c.low, c.high, c.kind as 'unpaired' | 'welch' | 'paired');
      close(r.tLow, c.tLow);
      close(r.tHigh, c.tHigh);
      close(r.pLow, c.pLow);
      close(r.pHigh, c.pHigh);
      close(r.p, c.p);
      close(r.df, c.df);
      expect(r.equivalent).toBe(c.p < 0.05);
    });
  }
  it('rejects bounds in the wrong order', () => {
    expect(() => tost([1, 2, 3], [2, 3, 4], 1, -1)).toThrow();
  });
});

describe("Levene's test vs SciPy", () => {
  for (const c of ref.levene)
    it(`${c.groups.length} groups`, () => {
      const r = oneWayAnova(c.groups).levene;
      close(r.F, c.F);
      close(r.p, c.p);
    });
});

describe("Cohen's kappa vs statsmodels", () => {
  for (const c of ref.kappa)
    it(`${c.table.length}×${c.table.length}, ${c.weights} weights`, () => {
      const r = cohensKappa(c.table, c.weights as KappaWeights);
      close(r.kappa, c.kappa);
      close(r.se, c.se);
      close(r.se0, c.se0);
      close(r.z, c.z);
      close(r.p, c.p, 1e-6);
      close(r.ci[0], c.low, 1e-6);
      close(r.ci[1], c.high, 1e-6);
    });
  it('needs a square table', () => {
    expect(() => cohensKappa([[1, 2, 3], [4, 5, 6]])).toThrow();
  });
});

describe('Cochran-Mantel-Haenszel vs statsmodels', () => {
  for (const c of ref.cmh)
    it(`${c.strata.length} strata${c.correction ? ', corrected' : ''}`, () => {
      const r = cmh(c.strata as [[number, number], [number, number]][], c.correction);
      close(r.oddsRatio, c.or);
      close(r.logOrSE, c.logOrSE);
      close(r.orCI[0], c.orLow, 1e-6);
      close(r.orCI[1], c.orHigh, 1e-6);
      close(r.riskRatio, c.rr);
      close(r.chi2, c.chi2);
      close(r.p, c.p, 1e-6);
      if (c.bd !== null) {
        close(r.breslowDay!.chi2, c.bd, 1e-6);
        close(r.breslowDay!.p, c.bdP!, 1e-5);
      }
    });
});

describe('distribution fits vs SciPy', () => {
  ref.distfit.forEach((c, i) =>
    it(`data set ${i + 1}`, () => {
      const r = fitDistributions(c.x);
      const f = Object.fromEntries(r.fits.map((x) => [x.id, x]));
      close(f.normal.params[0].value, c.normal.mean);
      close(f.normal.params[1].value, c.normal.sd);
      close(f.normal.logLik, c.normal.ll);
      close(f.lognormal.params[0].value, c.lognormal.gmean, 1e-6);
      close(f.lognormal.params[3].value, c.lognormal.sigma, 1e-6);
      close(f.lognormal.logLik, c.lognormal.ll, 1e-7);
      // SciPy's optimizer stops near, not at, the maximum: our likelihood must be at least as high.
      close(f.gamma.params[0].value, c.gamma.shape, 1e-3);
      close(f.gamma.params[1].value, c.gamma.scale, 1e-3);
      expect(f.gamma.logLik).toBeGreaterThanOrEqual(c.gamma.ll - 1e-7);
      close(f.gamma.logLik, c.gamma.ll, 1e-6);
      close(f.weibull.params[0].value, c.weibull.shape, 1e-3);
      close(f.weibull.params[1].value, c.weibull.scale, 1e-3);
      expect(f.weibull.logLik).toBeGreaterThanOrEqual(c.weibull.ll - 1e-7);
      close(f.exponential.params[0].value, c.exponential.scale, 1e-7);
      close(f.exponential.logLik, c.exponential.ll);
      close(r.weights.reduce((a, b) => a + b, 0), 1);
    }),
  );
  it('fits only the normal when a value is zero or negative', () => {
    const r = fitDistributions([-1, 2, 3, 4, 5]);
    expect(r.fits.map((f) => f.id)).toEqual(['normal']);
    expect(r.skipped).toContain('gamma');
  });
});

describe('normal tolerance factors (exact two-sided)', () => {
  for (const [n, P, g, k] of ref.tolerance)
    it(`n=${n}, ${P * 100}% coverage, ${g * 100}% confidence`, () => close(toleranceFactor(n, P, g), k, 2e-6));
  it('matches the published table value for n = 10, 90%, 95%', () => close(toleranceFactor(10, 0.9, 0.95), 2.856, 2e-4));
});
