import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { lowess } from '../src/stats/lowess';

// Reference values: statsmodels lowess (frac, it as given, delta = 0), see validation/reference.py.
describe('lowess smoother', () => {
  for (const [i, c] of (ref as unknown as { lowess: { x: number[]; y: number[]; frac: number; it: number; fit: number[] }[] }).lowess.entries())
    it(`matches the reference, case ${i + 1}`, () => {
      const r = lowess(c.x, c.y, c.frac, c.it);
      // statsmodels returns the fit in X order, as lowess does.
      r.y.forEach((v, k) => expect(v).toBeCloseTo(c.fit[k], 8));
    });
  it('passes two points through', () => {
    expect(lowess([2, 1], [4, 3]).y).toEqual([3, 4]);
  });
});
