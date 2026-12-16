import { describe, expect, it } from 'vitest';
import { resizeBy, scaledFont, widthLabel } from '../src/graph/resize';

describe('resizing a graph by its handles', () => {
  it('edge handles change one side', () => {
    expect(resizeBy(85, 65, 'e', 20, 50, true, false)).toEqual({ w: 105, h: 65, snap: undefined });
    expect(resizeBy(85, 65, 'n', 0, -10, true, false)).toEqual({ w: 85, h: 75, snap: undefined });
    expect(resizeBy(85, 65, 'w', 10, 0, true, false).w).toBe(75);
  });
  it('corners keep the shape when locked, and not when free', () => {
    const r = resizeBy(80, 60, 'se', 40, 0, true, false);
    expect([r.w, r.h]).toEqual([120, 90]);
    expect(resizeBy(80, 60, 'se', 40, 5, false, false)).toMatchObject({ w: 120, h: 65 });
    expect(resizeBy(80, 60, 'nw', -40, 0, true, false)).toMatchObject({ w: 120, h: 90 });
  });
  it('snaps widths to journal columns', () => {
    expect(resizeBy(80, 60, 'e', 33, 0, true)).toEqual({ w: 114, h: 60, snap: '1.5 column' });
    expect(resizeBy(80, 60, 'e', 33, 0, true, false).w).toBe(113);
    const c = resizeBy(80, 60, 'se', 6, 0, true);
    expect(c).toMatchObject({ w: 85, snap: '1 column' });
    expect(c.h).toBe(64);
  });
  it('stays within 30 to 250 mm', () => {
    expect(resizeBy(85, 65, 'se', -500, -500, false, false)).toMatchObject({ w: 30, h: 30 });
    expect(resizeBy(85, 65, 'e', 900, 0, true, false).w).toBe(250);
    const r = resizeBy(200, 100, 'se', 900, 0, true, false);
    expect(r.w).toBe(250);
    expect(r.h).toBe(125);
  });
  it('names journal widths and scales text to the half point', () => {
    expect(widthLabel(175)).toBe('2 column');
    expect(widthLabel(90)).toBeUndefined();
    expect(scaledFont(8, 85, 170)).toBe(16);
    expect(scaledFont(8, 85, 100)).toBe(9.5);
    expect(scaledFont(8, 200, 30)).toBe(5);
  });
});
