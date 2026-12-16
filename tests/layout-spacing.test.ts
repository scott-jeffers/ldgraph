import { describe, expect, it } from 'vitest';
import { gapCandidates, snapMove } from '../src/model/layoutItems';
import { rulerSteps } from '../src/components/Rulers';
import type { Layout, LayoutItem } from '../src/model/types';

const page = { widthMm: 175, heightMm: 75 } as Layout;
const box = (id: string, x: number, y: number, w = 20, h = 10): LayoutItem => ({ id, kind: 'text', x, y, w, h });

describe('even spacing on free-form layouts', () => {
  const left = box('a', 10, 20);
  const right = box('c', 110, 20);
  it('centres an item between two neighbours in its row and shows both spaces', () => {
    const s = snapMove(page, { x: 59, y: 21.3, w: 20, h: 10 }, [left, right]);
    expect(s.x).toBe(60);
    expect(s.gaps.map((g) => [g.a, g.b])).toEqual([[30, 60], [80, 110]]);
  });
  it('repeats an existing space next to a neighbour', () => {
    const mid = box('b', 40, 20); // space of 10 between a and b
    const s = snapMove(page, { x: 70.8, y: 20, w: 20, h: 10 }, [left, mid]);
    expect(s.x).toBe(70);
    expect(s.gaps.every((g) => g.b - g.a === 10)).toBe(true);
  });
  it('ignores items in another row', () => {
    expect(gapCandidates({ x: 50, y: 50, w: 20, h: 10 }, [left, right], 'x')).toEqual([]);
  });
  it('works up and down too', () => {
    const top = box('t', 140, 0, 20, 10);
    const bottom = box('u', 140, 60, 20, 10);
    const s = snapMove(page, { x: 140, y: 31, w: 20, h: 10 }, [top, bottom]);
    expect(s.y).toBe(30);
    expect(s.gaps).toHaveLength(2);
  });
});

describe('ruler ticks', () => {
  it('keeps labels readable at any zoom', () => {
    expect(rulerSteps(8)).toEqual({ minor: 1, major: 5 });
    expect(rulerSteps(4)).toEqual({ minor: 2, major: 10 });
    expect(rulerSteps(1)).toEqual({ minor: 5, major: 50 });
  });
});
