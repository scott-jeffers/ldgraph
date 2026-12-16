import { describe, expect, it } from 'vitest';
import { NAMED_COLORS, PALETTES } from '../src/graph/palette';

describe('per-data-set colors', () => {
  it('only offer colors from the validated palettes', () => {
    const allowed = new Set(Object.values(PALETTES).flatMap((p) => p.colors.map((c) => c.toUpperCase())));
    for (const c of NAMED_COLORS) expect(allowed.has(c.color.toUpperCase())).toBe(true);
    expect(new Set(NAMED_COLORS.map((c) => c.color)).size).toBe(NAMED_COLORS.length);
  });
});
