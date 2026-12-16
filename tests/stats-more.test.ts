import { describe as suite, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { friedman, kruskalWallis, mannWhitney, wilcoxon } from '../src/stats/nonparametric';
import { andersonDarling, dagostinoPearson, kolmogorovSmirnov, shapiroWilk } from '../src/stats/normality';
import { pearson, spearman } from '../src/stats/correlation';
import { areaUnderCurve } from '../src/stats/auc';
import { fitBand, fitModel, interpolateX } from '../src/stats/nonlinear';
import { qnorm, pnorm } from '../src/stats/distributions';
import { describe as desc } from '../src/stats/descriptive';

const M = ref.more;

function close(actual: number, expected: number, rel = 1e-9, abs = 1e-12) {
  const ok = Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual} (diff ${actual - expected})`);
}

suite('normal quantile', () => {
  it('inverts the CDF', () => [1e-12, 0.001, 0.025, 0.3, 0.5, 0.8, 0.975, 0.999999].forEach((p) => close(pnorm(qnorm(p)), p, 1e-12)));
});

suite('rank tests vs SciPy', () => {
  it('Mann-Whitney exact (no ties)', () => {
    const r = mannWhitney(M.mw_exact.a, M.mw_exact.b);
    expect(r.exact).toBe(true);
    close(r.U, M.mw_exact.U);
    close(r.p, M.mw_exact.p, 1e-12);
    close(r.hodgesLehmann, M.mw_exact.hl);
  });
  it('Mann-Whitney with ties (normal approximation)', () => {
    const r = mannWhitney(M.mw_ties.a, M.mw_ties.b);
    expect(r.exact).toBe(false);
    close(r.U, M.mw_ties.U);
    close(r.p, M.mw_ties.p, 1e-10);
    close(r.hodgesLehmann, M.mw_ties.hl, 1e-9, 1e-12);
  });
  it('Wilcoxon exact', () => {
    const r = wilcoxon(M.wilcoxon_exact.a, M.wilcoxon_exact.b);
    expect(r.exact).toBe(true);
    close(r.p, M.wilcoxon_exact.p, 1e-12);
    close(r.sumPositive, M.wilcoxon_exact.sumPos);
    close(r.sumNegative, M.wilcoxon_exact.sumNeg);
  });
  it('Wilcoxon with ties and a zero difference', () => {
    const r = wilcoxon(M.wilcoxon_ties.a, M.wilcoxon_ties.b);
    expect(r.zeros).toBe(1);
    close(r.p, M.wilcoxon_ties.p, 1e-10);
  });
  it('Kruskal-Wallis and Dunn (PlantGrowth)', () => {
    const { ctrl, trt1, trt2 } = ref.data.plant;
    const r = kruskalWallis([ctrl, trt1, trt2]);
    close(r.H, M.kw_plant.H, 1e-12);
    close(r.p, M.kw_plant.p, 1e-10);
    M.kw_plant.dunn.forEach((d, i) => close(r.dunn[i].p, d.p, 1e-9));
  });
  it('Kruskal-Wallis and Dunn (unequal n)', () => {
    const r = kruskalWallis(ref.data.unequal);
    close(r.H, M.kw_unequal.H, 1e-12);
    close(r.p, M.kw_unequal.p, 1e-10);
    M.kw_unequal.dunn.forEach((d, i) => close(r.dunn[i].p, d.p, 1e-9));
  });
  it('Friedman', () => {
    const r = friedman(M.friedman.cols);
    close(r.Q, M.friedman.Q, 1e-12);
    close(r.p, M.friedman.p, 1e-10);
  });
});

suite('normality tests vs SciPy and statsmodels', () => {
  for (const key of ['normal_plant', 'normal_skewed', 'normal_small'] as const) {
    const c = M[key];
    it(`Shapiro-Wilk (${key})`, () => {
      const r = shapiroWilk(c.x);
      close(r.stat, c.sw[0], 1e-6);
      close(r.p, c.sw[1], 1e-4);
    });
    it(`Anderson-Darling (${key})`, () => {
      if (c.x.length < 8) return expect(() => andersonDarling(c.x)).toThrow();
      const r = andersonDarling(c.x);
      close(r.stat, c.ad[0], 1e-9);
      close(r.p, c.ad[1], 1e-9);
    });
    it(`Kolmogorov-Smirnov (${key})`, () => {
      const r = kolmogorovSmirnov(c.x);
      close(r.stat, c.ks[0], 1e-9);
      if (c.ks[1] <= 0.1) close(r.p, c.ks[1], 1e-6);
      else expect(r.pAbove).toBe(0.1);
    });
  }
  it("D'Agostino-Pearson", () => {
    for (const key of ['normal_plant', 'normal_skewed'] as const) {
      const r = dagostinoPearson(M[key].x);
      close(r.stat, M[key].k2[0], 1e-9);
      close(r.p, M[key].k2[1], 1e-9);
      close(r.skewness, M[key].skew, 1e-9);
      close(r.kurtosis, M[key].kurt, 1e-9);
    }
  });
  it('Shapiro-Wilk with n = 3', () => {
    const r = shapiroWilk(M.normal_n3.x);
    close(r.stat, M.normal_n3.sw[0], 1e-9);
    close(r.p, M.normal_n3.sw[1], 1e-6);
  });
});

suite('correlation vs SciPy', () => {
  it('Pearson', () => {
    const r = pearson(M.corr.x, M.corr.y);
    close(r.r, M.corr.r, 1e-12);
    close(r.p, M.corr.p, 1e-8);
    close(r.ciLow, M.corr.ci[0], 1e-10);
    close(r.ciHigh, M.corr.ci[1], 1e-10);
  });
  it('Spearman', () => {
    const r = spearman(M.corr.sx, M.corr.sy);
    close(r.r, M.corr.rs, 1e-12);
    close(r.p, M.corr.ps, 1e-8);
  });
});

suite('area under curve', () => {
  it('trapezoid area, SE and CI', () => {
    const pts = M.auc.x.map((x, i) => {
      const d = desc(M.auc.y[i]);
      return { x, mean: d.mean, sd: d.sd, n: d.n };
    });
    const r = areaUnderCurve(pts);
    close(r.totalArea, M.auc.area, 1e-12);
    close(r.se, M.auc.se, 1e-12);
    close(r.ciLow, M.auc.ci[0], 1e-9);
    close(r.ciHigh, M.auc.ci[1], 1e-9);
    expect(r.peaks.length).toBe(1);
  });
});

suite('nonlinear regression vs SciPy curve_fit', () => {
  it('four-parameter dose-response', () => {
    const r = fitModel('agonist4', M.fit4.x, M.fit4.y);
    M.fit4.p.forEach((v, i) => close(r.params[i], v, 1e-6));
    M.fit4.se.forEach((v, i) => close(r.se[i], v, 1e-4));
    close(r.ss, M.fit4.ss, 1e-8);
    close(r.rSquared, M.fit4.r2, 1e-10);
    close(r.derived[0].value, 10 ** M.fit4.p[2], 1e-5);
  });
  it('one phase decay', () => {
    const r = fitModel('decay1', M.decay.x, M.decay.y);
    M.decay.p.forEach((v, i) => close(r.params[i], v, 1e-6));
    M.decay.se.forEach((v, i) => close(r.se[i], v, 1e-4));
  });
  it('Michaelis-Menten', () => {
    const r = fitModel('mm', M.mm.x, M.mm.y);
    M.mm.p.forEach((v, i) => close(r.params[i], v, 1e-6));
    M.mm.se.forEach((v, i) => close(r.se[i], v, 1e-4));
  });
  it('the wider equation library matches curve_fit', () => {
    const C = M.curves as Record<string, { x: number[]; y: number[]; p: number[]; se: number[]; ss: number }>;
    for (const id of ['fivePL', 'hill', 'totalbind', 'decay2', 'assoc2', 'boltzmann', 'power', 'poly3'] as const) {
      const c = C[id];
      const r = fitModel(id, c.x, c.y);
      try {
        close(r.ss, c.ss, 1e-7);
        c.p.forEach((v, i) => close(r.params[i], v, 1e-5, 1e-9));
        c.se.forEach((v, i) => close(r.se[i], v, 2e-3, 1e-9));
      } catch (e) {
        throw new Error(`${id}: ${(e as Error).message}`);
      }
    }
  });
  it('95% confidence band of the fitted curve (delta method)', () => {
    const B = ref.fitBand;
    const r4 = fitModel('agonist4', M.fit4.x, M.fit4.y);
    B.fit4.x.forEach((x, i) => close(fitBand(r4, x), B.fit4.half[i], 1e-4));
    const rd = fitModel('decay1', M.decay.x, M.decay.y);
    B.decay.x.forEach((x, i) => close(fitBand(rd, x), B.decay.half[i], 1e-4));
  });
  it('interpolates X from Y on the fitted curve', () => {
    const r = fitModel('agonist4', M.fit4.x, M.fit4.y);
    const x = interpolateX(r, 50, -10, -5);
    const [b, t, l, h] = r.params;
    close(x, l - Math.log10((t - b) / (50 - b) - 1) / h, 1e-9);
  });
});
