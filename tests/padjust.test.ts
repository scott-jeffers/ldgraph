import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { benjaminiHochberg, bonferroni, holm, holmSidak, sidak, twoStageBKY } from '../src/stats/multiple';

const R = ref.padjust;
const same = (a: number[], b: number[]) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(1e-12));

describe('correct a list of P values (statsmodels multipletests)', () => {
  it('Bonferroni, Holm, Šídák and Holm-Šídák', () => {
    same(bonferroni(R.p), R.bonferroni);
    same(holm(R.p), R.holm);
    same(sidak(R.p), R.sidak);
    same(holmSidak(R.p), R.holmSidak);
  });
  it('Benjamini-Hochberg and two-stage BKY q values', () => {
    same(benjaminiHochberg(R.p), R.bh);
    same(twoStageBKY(R.p, 0.05).q, R.bky);
  });
});
