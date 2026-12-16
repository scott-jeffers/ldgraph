import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { compareRegressions } from '../src/stats/regressionCompare';
import { hazardRatio } from '../src/stats/survival';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

describe('compare regression lines', () => {
  it('matches statsmodels nested-model F tests', () => {
    const r = ref.regcompare;
    const sets = r.sets.map((ys: number[]) => ys.map((y, i) => [r.x[i], y] as [number, number]));
    const c = compareRegressions(sets);
    close(c.slopes.F, r.slopesF);
    close(c.slopes.p, r.slopesP);
    close(c.intercepts!.F, r.interceptsF);
    expect(Math.abs(c.intercepts!.p - r.interceptsP)).toBeLessThan(1e-14);
    close(c.pooledSlope, r.pooledSlope);
  });
});

describe('hazard ratio', () => {
  it('matches Mantel-Haenszel and log-rank estimates', () => {
    const h = ref.hazard;
    const toS = (s: number[][]) => s.map(([time, e]) => ({ time, event: e === 1 }));
    const r = hazardRatio(toS(h.a), toS(h.b));
    close(r.mantelHaenszel, h.mh);
    close(r.ciLow, h.mhLow);
    close(r.ciHigh, h.mhHigh);
    close(r.logrank, h.logrank);
    close(r.lrLow, h.lrLow);
    close(r.lrHigh, h.lrHigh);
  });
});
