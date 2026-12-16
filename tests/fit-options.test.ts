import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { fitWith, model } from '../src/stats/nonlinear';
import { compileEquation } from '../src/stats/expr';

const M = ref.more as unknown as {
  curves: Record<string, { x: number[]; y: number[] }>;
  fitOpts: Record<'w_y2' | 'w_y' | 'fixed_h' | 'custom', { p: number[]; se: number[] }>;
};
const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThan(tol * (1 + Math.abs(b)));

describe('curve fit options vs curve_fit', () => {
  const h = M.curves.hill;
  it('weights by 1/Y² and 1/Y', () => {
    for (const [weight, key] of [['y2', 'w_y2'], ['y', 'w_y']] as const) {
      const r = fitWith(model('hill'), h.x, h.y, { weight });
      M.fitOpts[key].p.forEach((v, i) => close(r.params[i], v, 1e-6));
      M.fitOpts[key].se.forEach((v, i) => close(r.se[i], v, 1e-4));
    }
  });
  it('holds a parameter constant', () => {
    const r = fitWith(model('hill'), h.x, h.y, { fixed: [undefined, undefined, 1.5] });
    expect(r.params[2]).toBe(1.5);
    expect(r.fixed).toEqual([false, false, true]);
    expect(r.df).toBe(h.x.length - 2);
    M.fitOpts.fixed_h.p.forEach((v, i) => close(r.params[i], v, 1e-6));
    M.fitOpts.fixed_h.se.forEach((v, i) => close(r.se[i], v, 1e-4));
  });
  it('fits a user-defined equation', () => {
    const eq = compileEquation('Y = Bottom + (Top - Bottom) / (1 + exp((V50 - X) / Slope))');
    expect(eq.params).toEqual(['Bottom', 'Top', 'V50', 'Slope']);
    const b = M.curves.boltzmann;
    const m = { id: 'custom' as const, name: 'User', group: '', equation: '', params: eq.params, f: eq.f, guess: () => [0, 100, -30, 10] };
    const r = fitWith(m, b.x, b.y);
    M.fitOpts.custom.p.forEach((v, i) => close(r.params[i], v, 1e-6));
    M.fitOpts.custom.se.forEach((v, i) => close(r.se[i], v, 1e-4));
  });
});

describe('equation parser', () => {
  // A dummy parameter Zq keeps constant-only expressions valid.
  const ev = (s: string, x: number, p: number[] = []) => compileEquation(`${s} + 0*Zq`).f(x, [...p, 0]);
  it('follows the usual precedence', () => {
    expect(ev('Y = 2 + 3*X^2', 2)).toBe(14);
    expect(ev('-X^2', 3)).toBe(-9);
    expect(ev('2^3^2', 0)).toBe(512);
    expect(ev('(1+X)/2*4', 1)).toBe(4);
    expect(ev('log(100) + ln(exp(2)) + sqrt(16) + abs(-1) + max(1, X)', 5)).toBe(2 + 2 + 4 + 1 + 5);
    expect(ev('A*X + B', 2, [3, 1])).toBe(7);
    expect(ev('1.5e2 + pi*0', 0)).toBe(150);
  });
  it('rejects what it cannot read', () => {
    expect(() => compileEquation('Y = 3 + ')).toThrow();
    expect(() => compileEquation('Z = A*X')).toThrow(/only Y/);
    expect(() => compileEquation('Y = 2*X')).toThrow(/parameter/);
    expect(() => compileEquation('Y = A*X; alert(1)')).toThrow();
    expect(() => compileEquation('Y = (A*X')).toThrow();
  });
});
