import type { ScaleLinear } from 'd3-scale';

/** Pixels left empty between the two parts of a broken axis. */
export const BREAK_GAP = 8;

/** A Y scale with a stretch of values cut out: a lower and an upper part with a small gap between. */
export interface BrokenScale {
  (v: number): number;
  domain(): number[];
  range(): number[];
  ticks(n?: number): number[];
  /** The values left out, and the pixel band they would have used. */
  gap: [number, number];
  gapPx: [number, number];
}

/**
 * Break a ranged linear scale so values from `from` to `to` are left out. The lower part gets
 * `share` of the height. Returns the scale unchanged when the break doesn't fall inside it.
 */
export function breakScale(base: ScaleLinear<number, number>, br: { from: number; to: number; lowerShare?: number } | null | undefined): ScaleLinear<number, number> {
  if (!br || !(br.to > br.from) || 'base' in base) return base;
  const [d0, d1] = base.domain();
  const [r0, r1] = base.range();
  if (!(br.from > d0 && br.to < d1)) return base;
  const share = Math.min(0.9, Math.max(0.1, br.lowerShare ?? 0.66));
  const span = r1 - r0; // negative: SVG Y grows downward
  const lowerEnd = r0 + (span - Math.sign(span) * BREAK_GAP) * share;
  const upperStart = lowerEnd + Math.sign(span) * BREAK_GAP;
  const lin = (a: number, b: number, pa: number, pb: number) => (v: number) => pa + ((v - a) / (b - a)) * (pb - pa);
  const lower = lin(d0, br.from, r0, lowerEnd);
  const upper = lin(br.to, d1, upperStart, r1);
  const mid = lin(br.from, br.to, lowerEnd, upperStart);
  const f = ((v: number) => (v <= br.from ? lower(v) : v >= br.to ? upper(v) : mid(v))) as BrokenScale;
  f.domain = () => [d0, d1];
  f.range = () => [r0, r1];
  const part = (a: number, b: number, n: number) => {
    const t: number[] = [];
    const step = niceStep((b - a) / Math.max(1, n));
    for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + step * 1e-9; v += step) t.push(Number(v.toPrecision(12)));
    return t;
  };
  f.ticks = (n = 6) => [...part(d0, br.from, Math.max(2, Math.round(n * share))), ...part(br.to, d1, Math.max(1, Math.round(n * (1 - share))))];
  f.gap = [br.from, br.to];
  f.gapPx = [lowerEnd, upperStart];
  return f as unknown as ScaleLinear<number, number>;
}

/** 1, 2 or 5 times a power of ten, at or above `raw`. */
function niceStep(raw: number) {
  const e = 10 ** Math.floor(Math.log10(raw));
  const m = raw / e;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
}

export function isBroken(y: unknown): y is BrokenScale {
  return typeof y === 'function' && 'gap' in y;
}
