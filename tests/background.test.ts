import { describe, expect, it } from 'vitest';
import { newTable } from '../src/model/factory';
import type { Analysis } from '../src/model/types';
import { runAnalysis } from '../src/analysis/run';
import { dehydrate, hydrate } from '../src/analysis/hydrate';
import { cachedOutput, runCached } from '../src/analysis/cache';

function xyTable() {
  const t = newTable('xy', 'Decay', { datasets: 1, replicates: 1, rows: 10 });
  const xs = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12];
  t.x = xs;
  t.datasets[0].values = xs.map((x, i) => [100 * Math.exp(-0.3 * x) + 5 + [1, -1, 0.5, -0.5, 0.8, -0.2, 0.3, -0.6, 0.1, -0.4][i]]);
  return t;
}
const analysis = (t: ReturnType<typeof xyTable>, options: Analysis['options']): Analysis => ({
  id: 'a',
  name: 'Fit',
  type: 'nonlin',
  tableId: t.id,
  datasetIds: t.datasets.map((d) => d.id),
  options,
});

describe('results that cross from a worker', () => {
  it('survive structured cloning and rebuild the curve and its band', () => {
    const t = xyTable();
    for (const options of [{ model: 'decay1' as const }, { model: 'custom' as const, customEq: 'Y = A*exp(-K*X) + C', customInit: { A: 90, K: 0.2, C: 1 } }]) {
      const out = runAnalysis(analysis(t, options), t);
      const back = hydrate(structuredClone(dehydrate(out)));
      expect(back.tabs).toEqual(out.tabs);
      for (const x of [0, 2.5, 7, 11]) {
        expect(back.curves![0].f(x)).toBeCloseTo(out.curves![0].f(x), 12);
        expect(back.curves![0].band!(x)).toBeCloseTo(out.curves![0].band!(x), 10);
      }
    }
  });
  it('rebuilds linear regression lines with their band', () => {
    const t = xyTable();
    const a = { ...analysis(t, {}), type: 'linreg' as const };
    const out = runAnalysis(a, t);
    const back = hydrate(structuredClone(dehydrate(out)));
    expect(back.curves![0].f(3)).toBeCloseTo(out.curves![0].f(3), 12);
    expect(back.curves![0].band!(3)).toBeCloseTo(out.curves![0].band!(3), 12);
  });
  it('caches per table object, so an edit (a new object) recomputes', () => {
    const t = xyTable();
    const a = analysis(t, { model: 'decay1' });
    const first = runCached(a, t);
    expect(runCached(a, t)).toBe(first);
    expect(cachedOutput({ ...a, options: { model: 'assoc1' } }, t)).toBeUndefined();
    const edited = { ...t, datasets: t.datasets.map((d) => ({ ...d, values: d.values.map((r) => [r[0]! * 2]) })) };
    expect(runCached(a, edited)).not.toBe(first);
  });
});
