import { describe as suite, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { chiSqUpper, fUpper, pnorm, ptukey, qt, qtukey, tTwoTailed } from '../src/stats/distributions';
import { describe } from '../src/stats/descriptive';
import { tTest } from '../src/stats/ttest';
import { oneWayAnova } from '../src/stats/anova';
import { linearRegression } from '../src/stats/regression';

/** Relative closeness; absolute for values near zero. */
function close(actual: number, expected: number, rel = 1e-9, abs = 1e-12) {
  const ok = Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual} (diff ${actual - expected})`);
}

suite('distributions vs SciPy', () => {
  it('t two-tailed P', () => ref.dist.t_two.forEach(([t, df, p]) => close(tTwoTailed(t, df), p, 1e-10)));
  it('t quantile', () => ref.dist.qt.forEach(([p, df, q]) => close(qt(p, df), q, 1e-9)));
  it('F upper tail', () => ref.dist.f_upper.forEach(([f, a, b, p]) => close(fUpper(f, a, b), p, 1e-10)));
  it('chi-square upper tail', () => ref.dist.chisq_upper.forEach(([x, df, p]) => close(chiSqUpper(x, df), p, 1e-10)));
  it('normal CDF', () => ref.dist.pnorm.forEach(([z, p]) => close(pnorm(z), p, 1e-12, 1e-15)));
  // R's ptukey algorithm is accurate to about 1e-8 (the same algorithm R and Prism-class tools use).
  it('studentized range CDF', () => ref.dist.ptukey.forEach(([q, k, df, p]) => close(ptukey(q, k, df), p, 1e-7)));
  it('studentized range quantile', () => ref.dist.qtukey.forEach(([p, k, df, q]) => close(qtukey(p, k, df), q, 1e-6)));
});

suite('descriptive statistics', () => {
  it('matches SciPy on PlantGrowth ctrl', () => {
    const r = ref.tests.describe;
    const d = describe(r.values);
    close(d.mean, r.mean);
    close(d.sd, r.sd);
    close(d.sem, r.sem);
    close(d.median, r.median);
    close(d.q1, r.q1);
    close(d.q3, r.q3);
  });
});

suite('t tests (sleep data)', () => {
  const { g1, g2 } = ref.data.sleep;
  it('unpaired, pooled variance', () => {
    const r = tTest(g1, g2, 'unpaired');
    const e = ref.tests.sleep_unpaired;
    close(r.t, e.t);
    close(r.df, e.df);
    close(r.p, e.p);
    close(r.diff, e.diff);
    close(r.ciLow, e.ciLow);
    close(r.ciHigh, e.ciHigh);
    close(r.fTest!.F, e.ftest.F);
    close(r.fTest!.p, e.ftest.p, 1e-9);
  });
  it('Welch', () => {
    const r = tTest(g1, g2, 'welch');
    const e = ref.tests.sleep_welch;
    close(r.t, e.t);
    close(r.df, e.df);
    close(r.p, e.p);
    close(r.ciLow, e.ciLow, 1e-8);
    close(r.ciHigh, e.ciHigh, 1e-8);
  });
  it('paired', () => {
    const r = tTest(g1, g2, 'paired');
    const e = ref.tests.sleep_paired;
    close(r.t, e.t);
    close(r.p, e.p);
    close(r.ciLow, e.ciLow);
    close(r.ciHigh, e.ciHigh);
    close(r.pairing!.r, e.r);
    close(r.pairing!.p, e.rP_one, 1e-8);
  });
  it('matches the textbook R output (t = -4.0621, P = 0.002833)', () => {
    const r = tTest(g2, g1, 'paired');
    expect(r.t.toFixed(4)).toBe('-4.0621');
    expect(r.p.toFixed(6)).toBe('0.002833');
  });
});

suite('one-way ANOVA with Tukey', () => {
  for (const key of ['plant_anova', 'unequal_anova'] as const) {
    it(key, () => {
      const groups = key === 'plant_anova' ? [ref.data.plant.ctrl, ref.data.plant.trt1, ref.data.plant.trt2] : ref.data.unequal;
      const r = oneWayAnova(groups);
      const e = ref.tests[key];
      close(r.F, e.F);
      close(r.p, e.p);
      close(r.rSquared, e.rSquared);
      close(r.between.ss, e.ssb);
      close(r.brownForsythe.F, e.bf.F);
      close(r.brownForsythe.p, e.bf.p, 1e-9);
      close(r.bartlett!.chi2, e.bartlett.chi2);
      close(r.bartlett!.p, e.bartlett.p, 1e-9);
      e.tukey.forEach((row, i) => {
        const t = r.tukey[i];
        expect([t.a, t.b]).toEqual([row.a, row.b]);
        close(t.diff, row.diff);
        close(t.p, row.p, 1e-6, 1e-8);
        close(t.ciLow, row.ciLow, 1e-6);
        close(t.ciHigh, row.ciHigh, 1e-6);
      });
    });
  }
  it('matches the textbook R output for PlantGrowth (F = 4.846, P = 0.01591)', () => {
    const r = oneWayAnova([ref.data.plant.ctrl, ref.data.plant.trt1, ref.data.plant.trt2]);
    expect(r.F.toFixed(3)).toBe('4.846');
    expect(r.p.toFixed(5)).toBe('0.01591');
    expect(r.tukey.map((t) => t.p.toFixed(4))).toEqual(['0.3909', '0.1980', '0.0120']);
  });
});

suite('linear regression', () => {
  it('matches SciPy linregress', () => {
    const e = ref.tests.linreg;
    const r = linearRegression(e.x.map((x, i) => [x, e.y[i]] as [number, number]));
    close(r.slope, e.slope);
    close(r.intercept, e.intercept);
    close(r.rSquared, e.r2);
    close(r.slopeSE, e.slopeSE);
    close(r.interceptSE, e.interceptSE);
    close(r.slopeCI[0], e.slopeCI[0]);
    close(r.slopeCI[1], e.slopeCI[1]);
    close(r.p, e.p, 1e-6, 1e-30);
  });
});
