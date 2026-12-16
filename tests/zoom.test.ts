import { describe, expect, it } from 'vitest';
import { clampCanvas, stepCanvas, stepScale, wheelFactor } from '../src/ui/zoom';

describe('interface scale steps', () => {
  it('steps through fixed sizes and stops at the ends', () => {
    expect(stepScale(1, 1)).toBe(1.1);
    expect(stepScale(1, -1)).toBe(0.9);
    expect(stepScale(2, 1)).toBe(2);
    expect(stepScale(0.8, -1)).toBe(0.8);
    expect(stepScale(1.5, 0)).toBe(1);
  });
});

describe('canvas zoom', () => {
  it('steps to the next familiar percentage from any zoom', () => {
    expect(stepCanvas(1, 1)).toBe(1.1);
    expect(stepCanvas(1.33, 1)).toBe(1.5);
    expect(stepCanvas(1.33, -1)).toBe(1.25);
    expect(stepCanvas(6, 1)).toBe(6);
    expect(stepCanvas(0.25, -1)).toBe(0.25);
  });
  it('clamps to 25%..600%', () => {
    expect(clampCanvas(0.1)).toBe(0.25);
    expect(clampCanvas(9)).toBe(6);
  });
  it('turns a mouse notch into one moderate step and a pinch into small ones', () => {
    const notch = wheelFactor({ deltaY: -100, deltaMode: 0 });
    expect(notch).toBeGreaterThan(1.15);
    expect(notch).toBeLessThan(1.3);
    expect(wheelFactor({ deltaY: 100, deltaMode: 0 })).toBeCloseTo(1 / notch, 10);
    expect(wheelFactor({ deltaY: -4, deltaMode: 1 })).toBeCloseTo(notch, 10);
    const pinch = wheelFactor({ deltaY: -4, deltaMode: 0 });
    expect(pinch).toBeGreaterThan(1);
    expect(pinch).toBeLessThan(1.03);
  });
});
