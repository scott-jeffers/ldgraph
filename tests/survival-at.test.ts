import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { kaplanMeier, survivalAt } from '../src/stats/survival';

const M = ref.more as unknown as {
  surv: { m: number[][]; n: number[][] };
  survAt: Record<'m' | 'n', { t: number; S: number; se: number; lo: number; hi: number; risk: number }[]>;
};
const subj = (g: number[][]) => g.map(([time, e]) => ({ time, event: e === 1 }));
const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

describe('survival at chosen times', () => {
  for (const key of ['m', 'n'] as const) {
    it(`matches statsmodels KM with log-log CIs (${key})`, () => {
      const s = subj(M.surv[key]);
      const got = survivalAt(s, kaplanMeier(s), M.survAt[key].map((r) => r.t));
      M.survAt[key].forEach((r, i) => {
        close(got[i].survival, r.S);
        close(got[i].se, r.se);
        close(got[i].ciLow, r.lo);
        close(got[i].ciHigh, r.hi);
        expect(got[i].atRisk).toBe(r.risk);
      });
    });
  }
});
