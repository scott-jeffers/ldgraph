import { describe as suite, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { postHoc, pairsFor, type PairInput } from '../src/stats/posthoc';
import { rmAnova } from '../src/stats/anovaRM';
import { mean, ss } from '../src/stats/descriptive';

function close(actual: number, expected: number, rel = 1e-9, abs = 1e-12) {
  const ok = Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual} (diff ${actual - expected})`);
}

const UNEQUAL = [
  [12.1, 13.4, 11.8, 12.9, 14.2],
  [15.3, 16.1, 14.8, 15.9, 17.2, 16.4, 15.0],
  [13.0, 12.2, 13.9, 12.7],
  [18.4, 17.1, 19.0, 18.2, 17.7, 18.9],
];

function inputs(groups: number[][], family: 'all' | 'control'): PairInput[] {
  const N = groups.flat().length;
  const df = N - groups.length;
  const msw = groups.reduce((s, g) => s + ss(g), 0) / df;
  return pairsFor(groups.length, family).map(([a, b]) => ({
    a,
    b,
    diff: mean(groups[a]) - mean(groups[b]),
    se: Math.sqrt(msw * (1 / groups[a].length + 1 / groups[b].length)),
    df,
  }));
}

suite('multiple comparisons vs statsmodels and SciPy', () => {
  const R = ref.posthoc.unequal;
  it('Bonferroni, Šídák and Holm-Šídák adjusted P values', () => {
    const pin = inputs(UNEQUAL, 'all');
    for (const [method, key] of [
      ['bonferroni', 'bonferroni'],
      ['sidak', 'sidak'],
      ['holm-sidak', 'holm_sidak'],
    ] as const) {
      postHoc(pin, method, 4).forEach((r, i) => close(r.p, (R as Record<string, number[]>)[key][i], 1e-8, 1e-14));
    }
    postHoc(pin, 'lsd', 4).forEach((r, i) => close(r.p, R.raw[i], 1e-8, 1e-14));
    postHoc(pin, 'bonferroni', 4).forEach((r, i) => {
      close(r.ciLow!, R.bonferroni_ci[i][0], 1e-9);
      close(r.ciHigh!, R.bonferroni_ci[i][1], 1e-9);
    });
  });

  it("Dunnett's test against the first group", () => {
    const pin = inputs(UNEQUAL, 'control');
    const n0 = UNEQUAL[0].length;
    const lam = pin.map((c) => Math.sqrt(UNEQUAL[c.b].length / (UNEQUAL[c.b].length + n0)));
    const rows = postHoc(pin, 'dunnett', 4, 0.95, lam);
    rows.forEach((r, i) => {
      close(r.stat, R.dunnett.t[i], 1e-9);
      close(r.p, R.dunnett.p[i], 1e-6, 1e-12);
      // Confidence limits come from SciPy's quasi-Monte Carlo critical value (about 4 digits). SciPy reports group minus control; LDGraph reports control minus group.
      close(-r.ciHigh!, R.dunnett.ciLow[i], 1e-3);
      close(-r.ciLow!, R.dunnett.ciHigh[i], 1e-3);
    });
  });
});

suite('repeated-measures one-way ANOVA vs statsmodels AnovaRM', () => {
  it('F, P with sphericity assumed, and Geisser-Greenhouse', () => {
    const a = rmAnova(ref.rm.data, true);
    close(a.F, ref.rm.F, 1e-10);
    expect([a.dfn, a.dfd]).toEqual([ref.rm.dfn, ref.rm.dfd]);
    close(a.p, ref.rm.p, 1e-8);
    close(a.epsilon, ref.rm.epsilon, 1e-10);
    const g = rmAnova(ref.rm.data, false);
    close(g.p, ref.rm.pGG, 1e-8);
  });
});
