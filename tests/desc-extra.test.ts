import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { describeExtra } from '../src/stats/descriptiveExtra';
import { kendall } from '../src/stats/correlation';

const close = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(tol * (1 + Math.abs(b)));

describe('descriptive extras vs SciPy', () => {
  it('skewness, kurtosis, geometric and harmonic means, median CI', () => {
    for (const c of ref.descExtra as { x: number[]; skew: number; kurt: number; medianCI: number[]; gmean?: number; hmean?: number; gsd?: number; gci?: number[] }[]) {
      const e = describeExtra(c.x);
      close(e.skewness, c.skew);
      close(e.kurtosis, c.kurt);
      close(e.medianCI[0], c.medianCI[0]);
      close(e.medianCI[1], c.medianCI[1]);
      expect(e.medianCIConfidence).toBeGreaterThanOrEqual(0.95);
      if (c.gmean !== undefined) {
        close(e.geoMean, c.gmean);
        close(e.harmonicMean, c.hmean!);
        close(e.geoSDFactor, c.gsd!);
        close(e.geoCI[0], c.gci![0]);
        close(e.geoCI[1], c.gci![1]);
      } else expect(e.geoMean).toBeNaN();
    }
  });
  it("Kendall's tau-b and P (exact and tie-corrected)", () => {
    for (const c of ref.kendall) {
      const r = kendall(c.x, c.y);
      close(r.r, c.tau, 1e-12);
      close(r.p, c.p, 1e-9);
    }
  });
});
