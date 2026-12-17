import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { detectable, pncf, power, sampleSize, type PowerInput } from '../src/stats/power';

function close(actual: number, expected: number, rel = 1e-6, abs = 1e-9) {
  if (!(Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected)))) throw new Error(`expected ${expected}, got ${actual}`);
}

describe('noncentral F vs SciPy', () => {
  for (const [f, d1, d2, lam, p] of ref.ncf) it(`F=${f}, ${d1}, ${d2}, λ=${lam}`, () => close(pncf(f, d1, d2, lam), p, 1e-8));
});

describe('power and sample size vs statsmodels', () => {
  ref.power.forEach((c, i) => {
    const inp = { ...c } as unknown as PowerInput;
    it(`${c.test} #${i}`, () => {
      close(power(inp, c.n), c.power, 1e-6);
      close(sampleSize(inp, 0.8), c.nFor80, 1e-5);
      close(sampleSize(inp, 0.9), c.nFor90, 1e-5);
    });
  });
  it('detectable effect inverts power', () => {
    const t: PowerInput = { test: 'ttest', alpha: 0.05, diff: 5, sd: 6 };
    const d = detectable(t, 20, 0.8);
    close(power({ ...t, diff: d }, 20), 0.8, 1e-7);
    const p: PowerInput = { test: 'proportions', alpha: 0.05, p1: 0.3, p2: 0.15 };
    const p1 = detectable(p, 120, 0.8);
    expect(p1).toBeGreaterThan(0.15);
    close(power({ ...p, p1 }, 120), 0.8, 1e-7);
    const h: PowerInput = { test: 'logrank', alpha: 0.05, hr: 0.5, share: 0.5, eventProb: 0.6 };
    const hr = detectable(h, 200, 0.9);
    expect(hr).toBeLessThan(1);
    close(power({ ...h, hr }, 200), 0.9, 1e-7);
  });
  it("matches Schoenfeld (ignoring the far tail): 0.5 hazard ratio, 80% power needs about 65 events", () => {
    const n = sampleSize({ test: 'logrank', alpha: 0.05, hr: 0.5, share: 0.5, eventProb: 1 }, 0.8);
    close(n, (4 * (1.959963984540054 + 0.8416212335729143) ** 2) / Math.log(0.5) ** 2, 1e-5);
  });
});
