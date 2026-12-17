import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import {
  FRACTIONS,
  boxBehnken,
  centralComposite,
  desirability,
  fitDoe,
  fractionalFactorial,
  fullFactorial,
  makeDesign,
  maximizeInBox,
  overallDesirability,
  plackettBurman,
  predict,
  resolution,
  runOrder,
  stationaryPoint,
  PB_SIZES,
} from '../src/stats/doe';

const R = (ref as any).doe;
const srt = (M: number[][]) => M.map((r) => r.map((v) => Math.round(v * 1e9) / 1e9)).sort((a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; });

describe('designs match pyDOE3', () => {
  it('full factorials (standard order: first factor fastest)', () => {
    for (const k of [2, 3, 4, 5]) expect(srt(fullFactorial(k))).toEqual(R.full[k]);
    expect(fullFactorial(2)).toEqual([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
  });
  it('fractional factorials and their resolution', () => {
    for (const [k, ps] of Object.entries(FRACTIONS))
      for (const p of Object.keys(ps)) {
        const key = `${k},${p}`;
        expect(srt(fractionalFactorial(+k, +p))).toEqual(R.frac[key].rows);
        expect(resolution(+k, +p)).toBe(R.frac[key].resolution);
      }
  });
  it('central composite designs, rotatable and face-centred', () => {
    for (const k of [2, 3, 4]) {
      expect(srt(centralComposite(k, false))).toEqual(R.ccd[`${k}r`]);
      expect(srt(centralComposite(k, true))).toEqual(R.ccd[`${k}f`]);
    }
  });
  it('Box-Behnken designs', () => {
    for (const k of [3, 4, 5]) expect(srt(boxBehnken(k))).toEqual(R.bbd[k]);
  });
  it('Plackett-Burman designs are balanced and orthogonal', () => {
    for (const N of PB_SIZES) {
      const M = plackettBurman(N - 1);
      expect(M.length).toBe(N);
      for (let a = 0; a < N - 1; a++) {
        expect(M.reduce((s, r) => s + r[a], 0)).toBe(0);
        for (let b = a + 1; b < N - 1; b++) expect(M.reduce((s, r) => s + r[a] * r[b], 0)).toBe(0);
      }
    }
  });
  it('replicates, center points and a repeatable run order', () => {
    const d = makeDesign({ kind: 'full', k: 2, replicates: 2, center: 3 });
    expect(d.length).toBe(11);
    expect(d.slice(-3)).toEqual([[0, 0], [0, 0], [0, 0]]);
    expect(runOrder(11, 7)).toEqual(runOrder(11, 7));
    expect([...runOrder(11, 7)].sort((a, b) => a - b)).toEqual(Array.from({ length: 11 }, (_, i) => i));
  });
});

describe('response surface fit matches statsmodels', () => {
  const F = R.fit;
  const Y: number[] = [76.23, 74.36, 69.93, 70.95, 76.24, 78.23, 74.38, 77.61, 68.7, 79.12, 77.44, 72.27, 76.56, 79.28, 79.16, 79.69, 80.39, 79.81, 80.77, 79.84];
  const f = fitDoe(Y, F.x, ['A', 'B', 'C'], 'quadratic');
  it('coefficients, SEs, P values and fit statistics', () => {
    // statsmodels order: const, A, B, C, AB, AC, BC, A², B², C² — the same as modelTerms.
    f.coef.forEach((c, j) => expect(c).toBeCloseTo(F.params[j], 9));
    f.se.forEach((c, j) => expect(c).toBeCloseTo(F.bse[j], 9));
    f.p.forEach((c, j) => expect(Math.abs(c - F.pvalues[j])).toBeLessThan(1e-8));
    expect(f.rSquared).toBeCloseTo(F.r2, 10);
    expect(f.adjRSquared).toBeCloseTo(F.adjr2, 10);
    expect(f.press).toBeCloseTo(F.press, 8);
    expect(f.predRSquared).toBeCloseTo(F.predr2, 10);
    expect(f.model.F).toBeCloseTo(F.F, 8);
    expect(f.lackOfFit!.pureSS).toBeCloseTo(F.pure, 10);
    expect(f.lackOfFit!.pureDF).toBe(F.pure_df);
    expect(f.lackOfFit!.F).toBeCloseTo(F.lof_F, 8);
  });
  it('stationary point, its prediction interval and canonical eigenvalues', () => {
    const s = stationaryPoint(f, 3)!;
    s.x.forEach((v, j) => expect(v).toBeCloseTo(F.stationary[j], 9));
    expect(s.y).toBeCloseTo(F.stationary_y, 9);
    s.eigen.forEach((v, j) => expect(v).toBeCloseTo(F.eigen[j], 9));
    expect(s.kind).toBe('maximum');
    const p = predict(f, s.x);
    expect(p.y - p.half).toBeCloseTo(F.stationary_ci[0], 8);
    expect(p.y + p.half).toBeCloseTo(F.stationary_ci[1], 8);
  });
  it('a linear model', () => {
    const g = fitDoe(Y, F.x, ['A', 'B', 'C'], 'linear');
    g.coef.forEach((c, j) => expect(c).toBeCloseTo(F.linear_params[j], 9));
    g.p.forEach((c, j) => expect(Math.abs(c - F.linear_p[j])).toBeLessThan(1e-8));
  });
  it('maximizing the prediction finds the stationary maximum inside the box', () => {
    const s = stationaryPoint(f, 3)!;
    const best = maximizeInBox((x) => predict(f, x).y, 3, [-1.68, -1.68, -1.68], [1.68, 1.68, 1.68]);
    best.x.forEach((v, j) => expect(v).toBeCloseTo(s.x[j], 4));
  });
});

describe('desirability (Derringer-Suich)', () => {
  it('maximize, minimize and target', () => {
    expect(desirability(5, { goal: 'maximize', low: 0, high: 10 })).toBe(0.5);
    expect(desirability(12, { goal: 'maximize', low: 0, high: 10 })).toBe(1);
    expect(desirability(2, { goal: 'minimize', low: 0, high: 10 })).toBeCloseTo(0.8, 12);
    expect(desirability(7.5, { goal: 'target', low: 5, high: 10, target: 7.5 })).toBe(1);
    expect(desirability(6.25, { goal: 'target', low: 5, high: 10, target: 7.5 })).toBe(0.5);
    expect(desirability(11, { goal: 'target', low: 5, high: 10, target: 7.5 })).toBe(0);
  });
  it('overall desirability is the weighted geometric mean', () => {
    const g = [{ goal: 'maximize' as const, low: 0, high: 10 }, { goal: 'minimize' as const, low: 0, high: 10, weight: 2 }];
    expect(overallDesirability([5, 2], g)).toBeCloseTo(Math.exp((Math.log(0.5) + 2 * Math.log(0.8)) / 3), 12);
    expect(overallDesirability([0, 2], g)).toBe(0);
  });
});

describe('designed experiment analysis', () => {
  it('reads the granulation sample: factors, responses and the profiler', async () => {
    const { SAMPLES } = await import('../src/model/samples');
    const { runAnalysis } = await import('../src/analysis/run');
    const t = SAMPLES.find((x) => x.key === 'granulation')!.build();
    const a = { id: 'a', type: 'doe', name: 'DOE', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} } as never;
    const out = runAnalysis(a, t);
    expect(out.error).toBeUndefined();
    expect(out.profiler?.factors.map((f) => f.name)).toEqual(['Binder (%)', 'Water (%)', 'Mixing time (min)']);
    expect(out.profiler?.responses.map((r) => r.name)).toEqual(['Dissolution (%)', 'Hardness (kp)']);
    expect(out.tabs.map((x) => x.name)).toContain('Stationary point: Dissolution (%)');
    expect(out.tabs.at(-1)?.kind).toBe('profiler');
    const lin = runAnalysis({ ...(a as object), options: { doeModel: 'linear' } } as never, t);
    expect(lin.tabs.some((x) => x.name.startsWith('Stationary'))).toBe(false);
  });
});
