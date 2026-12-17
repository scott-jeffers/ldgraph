import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { decisionTree } from '../src/stats/tree';
import { choiceConjoint, ratingsConjoint, type Attribute } from '../src/stats/conjoint';

const R = (ref as unknown as { trees_conjoint: Record<string, any> }).trees_conjoint;
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));
const vars = ['x1', 'x2', 'x3', 'x4'];

describe('decision trees (CART), vs scikit-learn', () => {
  const T = R.tree;
  it('grows the same classification tree', () => {
    const r = decisionTree(T.X, T.yc, vars, ['low', 'mid', 'high'], { maxDepth: 3, minLeaf: 5 });
    expect(r.predicted).toEqual(T.clf_pred);
    expect(r.leaves).toBe(T.clf_leaves);
    expect(r.root.split!.variable).toBe(T.clf_root[0]);
    close(r.root.split!.threshold, T.clf_root[1], 1e-6);
    T.clf_imp.forEach((v: number, j: number) => close(r.importance[j], v, 1e-9));
  });
  it('grows the same regression tree', () => {
    const r = decisionTree(T.X, T.yr, vars, null, { maxDepth: 3, minLeaf: 8 });
    T.reg_pred.forEach((v: number, i: number) => close(r.predicted[i], v, 1e-9));
    expect(r.leaves).toBe(T.reg_leaves);
    T.reg_imp.forEach((v: number, j: number) => close(r.importance[j], v, 1e-9));
  });
});

describe('conjoint analysis, vs statsmodels', () => {
  it('ratings-based part-worths (effects coding) with SEs', () => {
    const C = R.ratings;
    const lv = [['A', 'B', 'C'], ['Tablet', 'Capsule', 'Liquid'], ['Bottle', 'Blister']];
    const attrs: Attribute[] = ['Brand', 'Dose form', 'Pack'].map((name, a) => ({ name, levels: lv[a], values: C.rows.map((r: number[]) => r[a]) }));
    const r = ratingsConjoint(attrs, C.y);
    close(r.intercept!, C.params[0], 1e-9);
    const est = r.terms.filter((t) => t.se != null && t.p != null).map((t) => t.estimate);
    C.params.slice(1).forEach((v: number, i: number) => close(est[i], v, 1e-9));
    const se = r.terms.filter((t) => t.p != null).map((t) => t.se!);
    C.bse.slice(1).forEach((v: number, i: number) => close(se[i], v, 1e-9));
    close(r.fit.r2, C.r2, 1e-10);
    close(r.fit.F, C.F, 1e-9);
    const brand = r.terms.filter((t) => t.attribute === 'Brand').reduce((s, t) => s + t.estimate, 0);
    close(brand, 0, 1e-12);
  });
  it('choice-based conditional logit', () => {
    const C = R.choice;
    const attrs: Attribute[] = [
      { name: 'Brand', levels: ['A', 'B', 'C'], values: C.a },
      { name: 'Pack', levels: ['Bottle', 'Blister'], values: C.b },
      { name: 'Price', levels: null, values: C.price },
    ];
    const r = choiceConjoint(attrs, C.set, C.chosen);
    const est = r.terms.filter((t) => t.p != null);
    C.params.forEach((v: number, i: number) => close(est[i].estimate, v, 1e-5));
    C.bse.forEach((v: number, i: number) => close(est[i].se!, v, 1e-4));
    close(r.fit.logLik, C.llf, 1e-8);
  });
});
