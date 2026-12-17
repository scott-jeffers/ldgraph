import { describe, expect, it } from 'vitest';
import { graphBox, PX_PER_MM } from '../src/graph/GraphSVG';

describe('graphs too small for their text', () => {
  it('keeps the drawing box at normal sizes, so text keeps its point size', () => {
    expect(graphBox({ widthMm: 70, heightMm: 65 })).toEqual({ W: 70 * PX_PER_MM, H: 65 * PX_PER_MM, scale: 1 });
    expect(graphBox({ widthMm: 85, heightMm: 60, title: 'Verbal score by region, 2008' }).scale).toBe(1);
  });
  it('draws a small graph on a larger box so its text shrinks to fit', () => {
    const b = graphBox({ widthMm: 30, heightMm: 44 });
    expect(b.scale).toBeGreaterThan(1.3);
    expect(b.W / b.H).toBeCloseTo(30 / 44);
    // Larger text needs a larger box.
    expect(graphBox({ widthMm: 30, heightMm: 44, fontPt: 12 }).scale).toBeGreaterThan(b.scale);
  });
  it('makes room for a long title', () => {
    const plain = graphBox({ widthMm: 50, heightMm: 50 }).scale;
    const titled = graphBox({ widthMm: 50, heightMm: 50, title: 'A very long title that cannot fit across fifty millimetres' }).scale;
    expect(titled).toBeGreaterThan(plain);
  });
});
