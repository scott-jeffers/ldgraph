import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { generalLinearModel, type GlmInteractions } from '../src/stats/glm';

const D = (ref as any).glm_data;
const SITES = ['North', 'South', 'East'];
const COATS = ['Film', 'Sugar'];
const site = { name: 'Site', levels: SITES, codes: D.site.map((s: string) => SITES.indexOf(s)) };
const coat = { name: 'Coating', levels: COATS, codes: D.coat.map((s: string) => COATS.indexOf(s)) };
const hard = { name: 'Hardness', values: D.h };
const close = (a: number, b: number, tol = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

const cases: [string, GlmInteractions, boolean][] = [
  ['none', 'none', true],
  ['factors', 'factors', true],
  ['all', 'all', true],
  ['oneway', 'none', false],
];

describe('general linear model matches statsmodels (Type III, sum coding) and LS means', () => {
  for (const [key, inter, two] of cases) {
    const R = (ref as any).glm[key];
    it(key, () => {
      const r = generalLinearModel(D.y, two ? [site, coat] : [site], [hard], inter);
      // statsmodels lists factor terms, then factor interactions, then covariate, then factor × covariate.
      const byName = (n: string) => r.terms.find((t) => t.name === n)!;
      const map: Record<string, string> = {
        'C(site, Sum)': 'Site',
        'C(coat, Sum)': 'Coating',
        'C(site, Sum):C(coat, Sum)': 'Site × Coating',
        h: 'Hardness',
        'C(site, Sum):h': 'Site × Hardness',
        'C(coat, Sum):h': 'Coating × Hardness',
      };
      expect(r.terms.length).toBe(R.terms.length);
      for (const [name, ss, df, F, p] of R.terms) {
        const t = byName(map[name]);
        close(t.ss, ss, 1e-7);
        expect(t.df).toBe(df);
        close(t.F, F, 1e-7);
        close(t.p, p, 1e-6);
      }
      close(r.rSquared, R.r2);
      close(r.adjRSquared, R.adjr2);
      close(r.residual.ss, R.sse);
      expect(r.residual.df).toBe(R.dfe);
      close(r.model.F, R.F);
      for (const f of r.lsmeans) {
        const L = R.lsmeans[f.factor === 'Site' ? 'site' : 'coat'];
        f.means.forEach((m, i) => {
          close(m.mean, L.means[i][0]);
          close(m.se, L.means[i][1], 1e-6);
        });
        f.diffs.forEach((d, i) => {
          close(d.diff, L.diffs[i][0]);
          close(d.se, L.diffs[i][1], 1e-6);
          close(d.t, L.diffs[i][2], 1e-6);
          expect(Math.abs(d.p - L.diffs[i][3])).toBeLessThan(2e-5);
        });
      }
    });
  }
});

describe('general linear model checks', () => {
  it('needs two levels and enough rows', () => {
    expect(() => generalLinearModel([1, 2, 3], [{ name: 'F', levels: ['a', 'b'], codes: [0, 0, 0] }], [])).toThrow(/two levels/);
    expect(() => generalLinearModel([1, 2, 3], [], [])).toThrow(/factor or covariate/);
  });
  it('one factor without covariates is one-way ANOVA', () => {
    const y = [4.17, 5.58, 5.18, 6.11, 4.81, 4.17, 4.41, 3.59, 6.31, 5.12, 5.54, 5.5];
    const r = generalLinearModel(y, [{ name: 'G', levels: ['a', 'b', 'c'], codes: [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2] }], []);
    const means = [0, 1, 2].map((g) => y.slice(4 * g, 4 * g + 4).reduce((s, v) => s + v, 0) / 4);
    r.lsmeans[0].means.forEach((m, i) => close(m.mean, means[i], 1e-10));
    close(r.terms[0].F, r.model.F, 1e-10);
  });
});
