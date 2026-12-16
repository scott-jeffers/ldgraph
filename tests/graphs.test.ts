import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { kde, silvermanBandwidth } from '../src/stats/kde';
import { encodeTiff } from '../src/graph/tiff';
import { formatTick } from '../src/graph/numberFormat';

describe('kernel density for violin plots (SciPy gaussian_kde, Silverman)', () => {
  const k = (ref as unknown as { kde: { values: number[]; x: number[]; bw: number; density: number[] } }).kde;
  it('bandwidth', () => expect(silvermanBandwidth(k.values)).toBeCloseTo(k.bw, 10));
  it('density', () => kde(k.values, k.x).forEach((d, i) => expect(d).toBeCloseTo(k.density[i], 10)));
  it('no spread gives NaN, not a spike', () => expect(kde([2, 2, 2], [2]).every(Number.isNaN)).toBe(true));
});

describe('TIFF writer', () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 10, 20, 30, 255]);
  const t = encodeTiff(rgba, 2, 2, 600);
  const dv = new DataView(t.buffer);
  it('has a little-endian TIFF header', () => {
    expect([t[0], t[1]]).toEqual([0x49, 0x49]);
    expect(dv.getUint16(2, true)).toBe(42);
  });
  it('stores size, RGB samples and 600 dpi', () => {
    const ifd = dv.getUint32(4, true);
    const n = dv.getUint16(ifd, true);
    const tags = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const p = ifd + 2 + i * 12;
      const type = dv.getUint16(p + 2, true);
      tags.set(dv.getUint16(p, true), type === 3 && dv.getUint32(p + 4, true) === 1 ? dv.getUint16(p + 8, true) : dv.getUint32(p + 8, true));
    }
    expect(tags.get(256)).toBe(2);
    expect(tags.get(257)).toBe(2);
    expect(tags.get(277)).toBe(3);
    expect(dv.getUint32(tags.get(282)!, true)).toBe(600);
    const data = tags.get(273)!;
    expect([...t.slice(data, data + 12)]).toEqual([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30]);
    expect(t.length).toBe(data + 12);
  });
});

describe('tick number format', () => {
  it('automatic', () => {
    expect(formatTick(2.5, 0.5)).toBe('2.5');
    expect(formatTick(-10, 5)).toBe('−10');
    expect(formatTick(12500, 2500)).toBe('12500');
  });
  it('thousands separators', () => {
    expect(formatTick(12500, 2500, 'thousands')).toBe('12,500');
    expect(formatTick(1000000, 500000, 'thousands')).toBe('1,000,000');
  });
  it('scientific', () => {
    expect(formatTick(0, 5000, 'sci')).toBe('0');
    expect(formatTick(20000, 5000, 'sci')).toBe('2×10⁴');
    expect(formatTick(25000, 5000, 'sci')).toBe('2.5×10⁴');
    expect(formatTick(0.003, 0.001, 'sci')).toBe('3×10⁻³');
    expect(formatTick(5, 1, 'sci')).toBe('5');
  });
});
