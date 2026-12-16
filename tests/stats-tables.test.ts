import { describe as suite, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { compareSurvival, kaplanMeier, type Subject } from '../src/stats/survival';
import { chiSquare, fisherExact, riskMeasures } from '../src/stats/contingency';
import { twoWayAnova } from '../src/stats/anova2';
import { multipleTTests } from '../src/stats/multiple';
import { nestedAnova } from '../src/stats/nested';

const M = ref.more;
function close(actual: number, expected: number, rel = 1e-9, abs = 1e-12) {
  const ok = Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual} (diff ${actual - expected})`);
}
const subj = (g: number[][]): Subject[] => g.map(([time, e]) => ({ time, event: e === 1 }));

suite('survival vs statsmodels', () => {
  it('Kaplan-Meier curves, Greenwood SE and median', () => {
    for (const [g, k] of [
      [M.surv.m, M.surv.kmM],
      [M.surv.n, M.surv.kmN],
    ] as const) {
      const km = kaplanMeier(subj(g));
      const ev = km.steps.filter((s) => s.events > 0);
      expect(ev.map((s) => s.time)).toEqual(k.times);
      ev.forEach((s, i) => {
        close(s.survival, k.surv[i], 1e-12);
        if (k.se[i] !== null) close(s.se, k.se[i] as number, 1e-10);
      });
      close(km.median, k.median);
    }
  });
  it('log-rank (Mantel-Cox)', () => {
    const r = compareSurvival([subj(M.surv.m), subj(M.surv.n)]);
    close(r.chi2, M.surv.logrank[0], 1e-10);
    close(r.p, M.surv.logrank[1], 1e-10);
  });
  it('Gehan-Breslow-Wilcoxon', () => {
    const r = compareSurvival([subj(M.surv.m), subj(M.surv.n)], 'gehan');
    close(r.chi2, M.surv.gehan[0], 1e-10);
    close(r.p, M.surv.gehan[1], 1e-10);
  });
  it('log-rank with three groups', () => {
    const r = compareSurvival([subj(M.surv.m), subj(M.surv.n), subj(M.surv.g3)]);
    close(r.chi2, M.surv.logrank3[0], 1e-10);
    close(r.p, M.surv.logrank3[1], 1e-10);
  });
});

suite('contingency vs SciPy', () => {
  for (const key of ['cont_aspirin', 'cont_small'] as const) {
    const c = M[key];
    it(`chi-square, Fisher, relative risk and odds ratio (${key})`, () => {
      const r = chiSquare(c.t);
      close(r.chi2, c.chi2, 1e-12);
      close(r.p, c.p, 1e-10);
      const y = chiSquare(c.t, true);
      close(y.chi2, c.chi2y, 1e-12);
      close(y.p, c.py, 1e-10);
      close(fisherExact(c.t), c.fisher, 1e-9);
      const rm = riskMeasures(c.t);
      close(rm.relativeRisk, c.rr, 1e-12);
      close(rm.rrCI[0], c.rrci[0], 1e-9);
      close(rm.rrCI[1], c.rrci[1], 1e-9);
      close(rm.oddsRatio, c.or, 1e-12);
      close(rm.orCI[0], c.orci[0], 1e-9);
      close(rm.orCI[1], c.orci[1], 1e-9);
    });
  }
  it('chi-square for a 2×3 table', () => {
    const r = chiSquare(M.cont_r3.t);
    close(r.chi2, M.cont_r3.chi2, 1e-12);
    close(r.p, M.cont_r3.p, 1e-10);
    expect(r.df).toBe(M.cont_r3.df);
  });
});

suite('two-way ANOVA vs statsmodels (Type III)', () => {
  for (const key of ['anova2_tooth', 'anova2_unbalanced', 'anova2_three'] as const) {
    it(key, () => {
      const c = M[key];
      const r = twoWayAnova(c.cells);
      const t = (n: string) => r.terms.find((x) => x.name === n)!;
      close(t('Interaction').F, c.inter[0], 1e-9);
      close(t('Interaction').p, c.inter[1], 1e-8);
      close(t('Row Factor').F, c.row[0], 1e-9);
      close(t('Row Factor').p, c.row[1], 1e-8, 1e-25);
      close(t('Column Factor').F, c.col[0], 1e-9);
      close(t('Column Factor').p, c.col[1], 1e-8);
      close(t('Residual').ss, c.res[0], 1e-10);
    });
  }
  it('Šídák comparisons within rows', () => {
    const r = twoWayAnova(M.anova2_tooth.cells);
    expect(r.method).toBe('Šídák');
    M.anova2_tooth.sidak.forEach((s, i) => {
      close(r.comparisons[i].diff, s.diff, 1e-12);
      close(r.comparisons[i].p, s.p, 1e-8);
    });
  });
  it('Tukey comparisons within rows', () => {
    const r = twoWayAnova(M.anova2_three.cells);
    expect(r.method).toBe('Tukey');
    M.anova2_three.tukey.forEach((p, i) => close(r.comparisons[i].p, p, 1e-6, 1e-9));
  });
  it('one value per cell leaves out the interaction', () => {
    const r = twoWayAnova(M.anova2_single.cells);
    expect(r.interactionTested).toBe(false);
    close(r.terms.find((x) => x.name === 'Row Factor')!.F, M.anova2_single.row[0], 1e-9);
    close(r.terms.find((x) => x.name === 'Column Factor')!.p, M.anova2_single.col[1], 1e-8);
  });
});

suite('multiple t tests vs statsmodels', () => {
  const rows = M.multi_t.rows as unknown as [number[], number[]][];
  it('Holm-Šídák', () => {
    const r = multipleTTests(rows);
    r.forEach((x, i) => {
      close(x.p, M.multi_t.p[i], 1e-10);
      close(x.adjusted, M.multi_t.holm[i], 1e-10);
      expect(x.significant).toBe(M.multi_t.holmRej[i]);
    });
  });
  it('two-stage false discovery rate (Q = 1%)', () => {
    const r = multipleTTests(rows, { correction: 'fdr', Q: 0.01 });
    r.forEach((x, i) => {
      close(x.adjusted, M.multi_t.q[i], 1e-10);
      expect(x.significant).toBe(M.multi_t.disc[i]);
    });
  });
});

suite('nested (mixed model) vs statsmodels MixedLM', () => {
  const toSubjects = (groups: number[][][]) => groups.flatMap((subs, g) => subs.map((values) => ({ group: g, values })));
  it('balanced nested t test', () => {
    const r = nestedAnova(toSubjects(M.nested_bal.groups));
    close(r.diffs[0].diff, M.nested_bal.diff[0], 1e-8);
    close(r.diffs[0].se, M.nested_bal.se[0], 1e-5);
    close(r.sigmaResidual2, M.nested_bal.sigma2, 1e-5);
    close(r.sigmaSubject2, M.nested_bal.subj2, 1e-5);
    expect(r.dfd).toBe(4);
  });
  it('unbalanced nested one-way ANOVA', () => {
    const r = nestedAnova(toSubjects(M.nested_unb.groups));
    r.diffs.forEach((d, i) => {
      close(d.diff, M.nested_unb.diff[i], 1e-5);
      // statsmodels takes SEs from the full Hessian (fixed and variance parameters together);
      // LDGraph uses the GLS covariance (X'V⁻¹X)⁻¹σ², as lme4 and SAS do. They agree closely, not exactly, when unbalanced.
      close(d.se, M.nested_unb.se[i], 2e-3);
    });
  });
});
