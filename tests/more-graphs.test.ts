import { describe, expect, it } from 'vitest';
import { HEAT_RAMP, bubbleKey, bubblePoints, bubbleRadius, heatColor, volcanoPoints } from '../src/graph/moreGraphs';
import type { DataTable } from '../src/model/types';

const multi = (cols: (number | null)[][]): DataTable =>
  ({
    id: 't',
    name: 'T',
    kind: 'multi',
    replicates: 1,
    xTitle: '',
    x: [],
    datasets: cols.map((c, i) => ({ id: `d${i}`, title: `V${i}`, values: c.map((v) => [v]) })),
  }) as unknown as DataTable;

/** OKLab lightness of a hex color, to check the ramp runs light to dark. */
function lightness(h: string) {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
}

describe('heatmap ramp', () => {
  it('runs strictly light to dark, one hue', () => {
    const L = HEAT_RAMP.map(lightness);
    for (let k = 1; k < L.length; k++) expect(L[k]).toBeLessThan(L[k - 1] - 0.05);
  });
  it('interpolates and clamps', () => {
    expect(heatColor(0)).toBe(HEAT_RAMP[0]);
    expect(heatColor(1)).toBe(HEAT_RAMP[HEAT_RAMP.length - 1]);
    expect(heatColor(-3)).toBe(HEAT_RAMP[0]);
    expect(lightness(heatColor(0.25))).toBeLessThan(lightness(heatColor(0.2)));
  });
});

describe('volcano classification', () => {
  const t = multi([
    [2, -1.5, 0.5, 3, 1, null],
    [0.001, 0.01, 0.0001, 0.2, 0.049, 0.01],
  ]);
  it('marks rows past both cut-offs and drops incomplete rows', () => {
    const pts = volcanoPoints(t, 0, 1, 1, 0.05);
    expect(pts.map((p) => p.cls)).toEqual(['up', 'down', 'none', 'none', 'up']);
    expect(pts[0].y).toBeCloseTo(3, 10);
  });
  it('rejects P values outside (0, 1] and the same variable twice', () => {
    expect(volcanoPoints(multi([[1, 2], [0, 1.5]]), 0, 1, 1, 0.05)).toEqual([]);
    expect(volcanoPoints(t, 0, 0, 1, 0.05)).toEqual([]);
  });
});

describe('bubbles', () => {
  it('keeps complete rows with non-negative size', () => {
    const t = multi([
      [1, 2, 3, 4],
      [5, 6, null, 8],
      [10, -1, 3, 40],
    ]);
    expect(bubblePoints(t, 0, 1, 2).map((p) => p.row)).toEqual([0, 3]);
  });
  it('scales area, not radius, with size', () => {
    expect(bubbleRadius(25, 100, 10)).toBeCloseTo(5, 10);
    expect(bubbleRadius(100, 100, 10)).toBe(10);
  });
  it('picks round key sizes within the data', () => {
    expect(bubbleKey(730)).toEqual([500, 250, 125]);
    expect(bubbleKey(0.18)).toEqual([0.1, 0.05, 0.025]);
    expect(bubbleKey(0)).toEqual([]);
  });
});
