import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { fitModel, model } from '../src/stats/nonlinear';
import { robustFit, routFit, rsdr } from '../src/stats/robust';

const R = (ref.more as unknown as { robust: { x: number[]; y: number[]; scale: number; p: number[] } }).robust;
const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThan(tol * (1 + Math.abs(b)));

describe('robust curve fitting', () => {
  it('matches SciPy least_squares with a Cauchy loss at a fixed scale', () => {
    const r = robustFit(model('hill'), R.x, R.y, { scale: R.scale });
    R.p.forEach((v, i) => close(r.fit.params[i], v, 1e-6));
  });
  it('is pulled less by outliers than least squares', () => {
    const ls = fitModel('hill', R.x, R.y);
    const rb = robustFit(model('hill'), R.x, R.y);
    expect(Math.abs(rb.fit.params[0] - 100)).toBeLessThan(Math.abs(ls.params[0] - 100));
  });
  it('RSDR is the 68.27th percentile of |residuals| scaled by N/(N − K)', () => {
    const r = [0, 1, -2, 3, -4, 5, 6, -7, 8, 9];
    // sorted |r|: 0..9; position 0.6827 × 9 = 6.1443 → 6.1443; × 10/8
    close(rsdr(r, 2), 6.1443 * (10 / 8), 1e-12);
  });
});

describe('ROUT outlier removal', () => {
  it('finds the two planted outliers and refits without them', () => {
    const r = routFit(model('hill'), R.x, R.y, 0.01);
    expect(r.outliers).toEqual([7, 12]);
    expect(r.fit.n).toBe(R.x.length - 2);
  });
  it('finds nothing in clean data', () => {
    const x = [0.1, 0.3, 1, 2, 4, 8, 16, 32, 64, 0.1, 0.3, 1, 2, 4, 8, 16, 32, 64];
    const noise = [1.2, -0.8, 0.5, -1.1, 0.9, -0.4, 1.4, -1.3, 0.2, -0.6, 0.7, -0.2, 1.0, -0.9, 0.3, -1.2, 0.8, -0.5];
    const y = x.map((v, i) => (100 * v ** 1.2) / (4 ** 1.2 + v ** 1.2) + noise[i]);
    expect(routFit(model('hill'), x, y, 0.01).outliers).toEqual([]);
  });
});
