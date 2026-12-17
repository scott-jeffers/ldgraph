import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { stability, type StabilityBatch } from '../src/stats/stability';

const R = (ref as unknown as { stability: Record<string, any> }).stability;
const T = [0, 3, 6, 9, 12, 18, 24];
const Y: Record<string, number[]> = {
  'Batch 1': [100.6, 100.6, 99.3, 99.6, 98.6, 97.7, 97.5],
  'Batch 2': [101.3, 100.7, 100.4, 100.1, 99.1, 98.3, 96.8],
  'Batch 3': [100.1, 99.6, 98.9, 98.4, 98.0, 97.6, 96.8],
};
const batches: StabilityBatch[] = Object.entries(Y).map(([name, ys]) => ({ name, pts: T.map((t, i) => [t, ys[i]] as [number, number]) }));
const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol * Math.max(1, Math.abs(b)));

describe('stability (ICH Q1E)', () => {
  it('tests poolability like a Type I ANCOVA and picks the model', () => {
    const r = stability(batches, 95);
    close(r.pSlopes, R.p_slopes);
    close(r.pIntercepts, R.p_intercepts);
    expect(r.model).toBe(R.model);
  });
  it('finds where the one-sided 95% lower bound meets the limit', () => {
    const r = stability(batches, 95);
    r.shelf.forEach((s, i) => close(s.time, R.shelf[i], 1e-6));
    R.lower_at_24.forEach((v: number, i: number) => close(r.bounds(i, 24).lower, v, 1e-8));
    close(r.shelfLife, Math.min(...R.shelf), 1e-6);
    expect(r.shelf.every((s) => s.limit === 'lower')).toBe(true);
  });
  it('uses 97.5% bounds with two limits', () => {
    const r = stability(batches.slice(0, 1), 95, 105);
    expect(r.model).toBe('pooled');
    close(r.shelfLife, R.one_two_sided, 1e-6);
  });
  it('pools batches that agree', () => {
    const same = [0, 1, 2].map((k) => ({ name: `B${k}`, pts: T.map((t, i) => [t, 100 - 0.2 * t + [0.3, -0.2, 0.1, -0.3, 0.2, 0, -0.1][(i + k) % 7]] as [number, number]) }));
    const r = stability(same, 95);
    expect(r.model).toBe('pooled');
    expect(r.shelf).toHaveLength(1);
  });
  it('explains missing inputs', () => {
    expect(() => stability(batches)).toThrow(/acceptance criterion/);
    expect(() => stability([{ name: 'A', pts: [[0, 1], [0, 2]] }], 0)).toThrow(/two or more times/);
  });
});
