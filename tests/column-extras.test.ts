import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { blandAltman, clopperPearson, grubbs, roc } from '../src/stats/columnExtras';

const close = (a: number, b: number, tol = 1e-8) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));
const E = ref.extras;

describe('Grubbs outlier test', () => {
  it('matches the NIST formulas step by step', () => {
    const g = grubbs(E.grubbs.x);
    expect(g.steps.length).toBe(E.grubbs.steps.length);
    g.steps.forEach((s, i) => {
      const r = E.grubbs.steps[i];
      expect(s.value).toBe(r.value);
      close(s.G, r.G);
      close(s.critical, r.critical, 1e-7);
      close(s.p, r.p, 1e-7);
    });
  });
});

describe('ROC and exact proportion CI', () => {
  it('matches Mann-Whitney AUC and Hanley-McNeil SE', () => {
    const r = roc(E.roc.controls, E.roc.patients);
    close(r.auc, E.roc.auc);
    close(r.se, E.roc.se);
    close(r.p, E.roc.p, 1e-6);
  });
  it('matches SciPy Clopper-Pearson', () => {
    const [lo, hi] = clopperPearson(E.cp.k, E.cp.n);
    close(lo, E.cp.low, 1e-9);
    close(hi, E.cp.high, 1e-9);
  });
});

describe('Bland-Altman', () => {
  it('matches bias, SD, limits of agreement and bias CI', () => {
    const b = blandAltman(E.ba.a, E.ba.b);
    close(b.bias, E.ba.bias);
    close(b.sdDiff, E.ba.sd);
    close(b.loa[0], E.ba.loa[0], 1e-7);
    close(b.loa[1], E.ba.loa[1], 1e-7);
    close(b.biasCI[0], E.ba.biasCI[0], 1e-7);
    close(b.biasCI[1], E.ba.biasCI[1], 1e-7);
  });
});
