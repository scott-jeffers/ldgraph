import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { demingRegression, pca } from '../src/stats/pcaDeming';

const close = (a: number, b: number, tol = 1e-7) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('PCA', () => {
  it('matches numpy eigen-decomposition of the correlation matrix', () => {
    const r = pca(ref.pca.x);
    r.eigenvalues.forEach((v, i) => close(v, ref.pca.eig[i], 1e-9));
    r.eigenvectors.forEach((row, j) => row.forEach((v, c) => close(Math.abs(v), ref.pca.absVec[j][c], 1e-7)));
    close(r.cumulative[r.cumulative.length - 1], 1);
  });
});

describe('Deming regression', () => {
  it('matches orthogonal regression (scipy.odr) and its jackknife SEs', () => {
    const D = ref.deming;
    const r = demingRegression(D.x, D.y, 1);
    close(r.slope, D.slope, 1e-6);
    expect(Math.abs(r.intercept - D.intercept)).toBeLessThan(1e-6);
    close(r.slopeSE, D.slopeSE, 1e-5);
    close(r.interceptSE, D.interceptSE, 1e-5);
  });
});
