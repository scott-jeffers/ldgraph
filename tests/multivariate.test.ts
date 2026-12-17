import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { discriminant } from '../src/stats/discriminant';
import { factorAnalysis } from '../src/stats/factor';
import { pls, plsFit } from '../src/stats/pls';

const R = (ref as unknown as { multivariate: Record<string, any> }).multivariate;
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

describe('linear discriminant analysis (Fisher iris, vs scikit-learn and statsmodels)', () => {
  const L = R.lda;
  const r = discriminant(L.X, L.g, ['setosa', 'versicolor', 'virginica'], ['SL', 'SW', 'PL', 'PW']);
  it('classifies like scikit-learn, resubstitution and leave-one-out', () => {
    expect(r.predicted).toEqual(L.pred);
    expect(r.looPredicted).toEqual(L.loo);
    L.post_first.forEach((row: number[], i: number) => row.forEach((v, k) => close(r.posterior[i][k], v, 1e-8)));
    L.post_70.forEach((v: number, k: number) => close(r.posterior[70][k], v, 1e-8));
  });
  it("gives the canonical eigenvalues and Wilks' lambda with Rao's F", () => {
    L.eigen.forEach((v: number, i: number) => close(r.functions[i].eigenvalue, v, 1e-8));
    const [lam, F, d1, d2, p] = L.wilks;
    close(r.wilks.lambda, lam, 1e-9);
    close(r.wilks.F, F, 1e-8);
    close(r.wilks.df1, d1);
    close(r.wilks.df2, d2);
    expect(r.wilks.p).toBeLessThan(1e-100);
    expect(p).toBeLessThan(1e-100);
  });
});

describe('factor analysis (maximum likelihood, varimax), vs scikit-learn', () => {
  const F = R.factor;
  const vars = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'];
  it('matches the rotated and unrotated loadings', () => {
    const r = factorAnalysis(F.X, vars, 2);
    F.loadings.forEach((row: number[], j: number) => row.forEach((v, f) => close(r.loadings[j][f], v, 1e-5)));
    F.uniq.forEach((v: number, j: number) => close(r.uniqueness[j], v, 1e-5));
    const r0 = factorAnalysis(F.X, vars, 2, 'none');
    F.loadings_none.forEach((row: number[], j: number) => row.forEach((v, f) => close(r0.loadings[j][f], v, 1e-5)));
  });
  it('gives the eigenvalues, Bartlett sphericity and KMO, and picks two factors by itself', () => {
    const r = factorAnalysis(F.X, vars);
    expect(r.nFactors).toBe(2);
    F.eigen.forEach((v: number, i: number) => close(r.eigenvalues[i], v, 1e-9));
    close(r.bartlett.chi2, F.bartlett[0], 1e-8);
    close(r.kmo, F.kmo, 1e-9);
  });
});

describe('PLS regression (Linnerud), vs scikit-learn', () => {
  const P = R.pls;
  it('matches the coefficients and weights', () => {
    for (const A of [1, 2]) {
      const f = plsFit(P.X, P.Y, A);
      const e = P.coef[String(A)];
      e.coef.forEach((row: number[], j: number) => row.forEach((v, k) => close(f.coef[j][k], v, 1e-7)));
      e.intercept.forEach((v: number, k: number) => close(f.intercept[k], v, 1e-7));
      e.x_weights.forEach((row: number[], j: number) => row.forEach((v, a) => close(Math.abs(f.weights[j][a]), Math.abs(v), 1e-7)));
    }
  });
  it('gives the leave-one-out Q² for each number of components', () => {
    const r = pls(P.X, P.Y, ['Chins', 'Situps', 'Jumps'], ['Weight', 'Waist', 'Pulse'], 3);
    P.q2.forEach((v: number, a: number) => close(r.q2[a], v, 1e-7));
  });
});
