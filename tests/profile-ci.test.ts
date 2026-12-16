import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { fitModel } from '../src/stats/nonlinear';
import { profileCIs } from '../src/stats/profile';

const M = ref.more as unknown as {
  curves: Record<string, { x: number[]; y: number[] }>;
  profile: Record<string, [number, number][]>;
};

describe('profile-likelihood confidence intervals', () => {
  for (const id of ['hill', 'boltzmann', 'power'] as const) {
    it(`${id} matches SciPy refits`, () => {
      const c = M.curves[id];
      const fit = fitModel(id, c.x, c.y);
      const ci = profileCIs(id, c.x, c.y, fit);
      M.profile[id].forEach(([lo, hi], j) => {
        expect(Math.abs(ci[j][0] - lo)).toBeLessThan(1e-5 * (Math.abs(lo) + 1));
        expect(Math.abs(ci[j][1] - hi)).toBeLessThan(1e-5 * (Math.abs(hi) + 1));
      });
    });
  }
  it('limits are asymmetric around the estimate', () => {
    const c = M.curves.hill;
    const fit = fitModel('hill', c.x, c.y);
    const [lo, hi] = profileCIs('hill', c.x, c.y, fit)[1];
    expect(lo).toBeLessThan(fit.params[1]);
    expect(hi).toBeGreaterThan(fit.params[1]);
    expect(Math.abs(hi - fit.params[1] - (fit.params[1] - lo))).toBeGreaterThan(1e-3);
  });
});
