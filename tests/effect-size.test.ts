import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { anovaEffects, cohenDPaired, cohenDUnpaired, pnct, rankBiserialU } from '../src/stats/effectSize';
import { tTest } from '../src/stats/ttest';
import { oneWayAnova } from '../src/stats/anova';
import { mannWhitney } from '../src/stats/nonparametric';

const E = ref.effect;
const close = (a: number, b: number, tol = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(tol * (1 + Math.abs(b)));

describe('effect sizes', () => {
  it('noncentral t CDF matches SciPy', () => {
    for (const [t, df, n, p] of E.nct) close(pnct(t, df, n), p, 1e-8);
  });
  it("Cohen's d and Hedges' g for unpaired data, noncentral-t CI", () => {
    const { g1, g2 } = ref.data.sleep;
    const r = tTest(g1, g2, 'unpaired');
    const e = cohenDUnpaired(r.t, r.nA, r.nB);
    close(e.d, E.unpaired.d);
    close(e.dCI[0], E.unpaired.lo, 1e-6);
    close(e.dCI[1], E.unpaired.hi, 1e-6);
    close(e.g, E.unpaired.g);
  });
  it("Cohen's dz for paired data", () => {
    const { g1, g2 } = ref.data.sleep;
    const r = tTest(g1, g2, 'paired');
    const e = cohenDPaired(r.t, r.pairing!.nPairs);
    close(e.d, E.paired.d);
    close(e.dCI[0], E.paired.lo, 1e-6);
    close(e.dCI[1], E.paired.hi, 1e-6);
    close(e.g, E.paired.g);
  });
  it('eta squared, omega squared and f for one-way ANOVA', () => {
    const r = oneWayAnova(ref.data.unequal);
    const e = anovaEffects(r.between.ss, r.between.df, r.within.ss, r.within.df);
    close(e.eta2, E.anova.eta2);
    close(e.omega2, E.anova.omega2);
    close(e.f, E.anova.f);
  });
  it('rank-biserial correlation for Mann-Whitney', () => {
    const { g1, g2 } = ref.data.sleep;
    const r = mannWhitney(g1, g2);
    close(rankBiserialU(r.sumRankA - (r.nA * (r.nA + 1)) / 2, r.nA, r.nB), E.rankBiserial);
  });
});

describe('partial effect sizes', () => {
  it('partial eta and omega squared match the F-based forms', async () => {
    const { partialEffects } = await import('../src/stats/effectSize');
    const [ssE, dfE] = E.partialRes;
    for (const p of E.partial) {
      const e = partialEffects(p.ss, p.df, ssE, dfE, 60);
      close(e.eta2, p.eta2);
      close(e.omega2, p.omega2);
    }
  });
});
