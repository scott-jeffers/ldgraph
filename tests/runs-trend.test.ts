import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { runsTest } from '../src/stats/runs';
import { logrankTrend } from '../src/stats/survival';
import { rowStats } from '../src/analysis/column3';
import { newTable } from '../src/model/factory';

const R = ref.more2;
const close = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('runs test', () => {
  it('matches exact enumeration', () => {
    const r = runsTest(R.runsRes)!;
    expect(r.runs).toBe(R.runs);
    close(r.p, R.runsP);
  });
});

describe('log-rank test for trend', () => {
  it('matches the Collett formula', () => {
    const g = R.lt.map((grp: number[][]) => grp.map(([time, e]) => ({ time, event: e === 1 })));
    const r = logrankTrend(g);
    close(r.chi2, R.ltChi2);
    close(r.p, R.ltP, 1e-7);
  });
});

describe('row statistics', () => {
  it('matches numpy mean and SD across a row', () => {
    const t = newTable('grouped', 'r', { datasets: 1, replicates: 4, rows: 3 });
    t.datasets[0].values = R.rows.map((r: (number | null)[]) => [...r, ...Array(4 - r.length).fill(null)]);
    const out = rowStats({ id: 'a', name: 'r', type: 'rowstats', tableId: t.id, datasetIds: [t.datasets[0].id], options: {} }, t, [0]);
    const body = out.tabs[0].rows.filter((r) => !r.section);
    R.rowStats.forEach((want: { mean: number; sd: number; n: number }, k: number) => {
      close(Number(body[k].values![0]), want.mean, 1e-3);
      close(Number(body[k].values![1]), want.sd, 1e-3);
      expect(body[k].values![3]).toBe(String(want.n));
    });
  });
});
