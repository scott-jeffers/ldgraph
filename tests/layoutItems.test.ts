import { describe, expect, it } from 'vitest';
import { alignItems, clampItem, distributeItems, freeLetters, itemsFromGrid, layoutGraphIds, restack, snapMove, toFree } from '../src/model/layoutItems';
import type { Layout, LayoutItem } from '../src/model/types';

const grid: Layout = { id: 'l', name: 'Fig', widthMm: 174, heightMm: 120, rows: 2, cols: 2, panels: ['a', 'b', null, 'c'], letters: 'upper', gapMm: 4 };
const box = (id: string, x: number, y: number, w = 20, h = 20): LayoutItem => ({ id, kind: 'graph', graphId: id, x, y, w, h });

describe('free-form layouts', () => {
  it('copies the grid cells exactly', () => {
    const items = itemsFromGrid(grid);
    expect(items.map((i) => i.graphId)).toEqual(['a', 'b', 'c']);
    expect(items[0]).toMatchObject({ x: 0, y: 0, w: 85, h: 58 });
    expect(items[2]).toMatchObject({ x: 89, y: 62, w: 85, h: 58 });
  });
  it('keeps items made earlier when switching back', () => {
    const l = { ...grid, items: [box('z', 5, 5)] };
    expect(toFree(l).items!.map((i) => i.id)).toEqual(['z']);
    expect(layoutGraphIds({ ...l, mode: 'free' })).toEqual(['z']);
    expect(layoutGraphIds(grid)).toEqual(['a', 'b', 'c']);
  });
  it('letters graphs like a page, rows first', () => {
    const l: Layout = { ...grid, mode: 'free', items: [box('r', 100, 3), box('l', 0, 0), box('d', 50, 70), { id: 't', kind: 'text', text: 'x', x: 0, y: 50, w: 10, h: 5 }] };
    const m = freeLetters(l);
    expect([m.get('l'), m.get('r'), m.get('d'), m.get('t')]).toEqual(['A', 'B', 'C', undefined]);
    expect(freeLetters({ ...l, letters: 'lower' }).get('r')).toBe('b');
  });
  it('snaps to other items and the page, else whole millimetres', () => {
    const others = [box('o', 50, 10)];
    expect(snapMove(grid, { x: 70.8, y: 33.3, w: 20, h: 20 }, others)).toMatchObject({ x: 70, y: 33 });
    const s = snapMove(grid, { x: 49.2, y: 11.1, w: 20, h: 20 }, others);
    expect([s.x, s.y]).toEqual([50, 10]);
    expect(s.guides.map((g) => g.axis).sort()).toEqual(['x', 'y']);
    expect(snapMove(grid, { x: 153.4, y: 0.6, w: 20, h: 20 }, []).x).toBe(154);
  });
  it('keeps items on the page', () => {
    expect(clampItem(grid, box('a', 170, -4, 30, 2))).toMatchObject({ x: 144, y: 0, w: 30, h: 5 });
  });
  it('aligns, spaces evenly and restacks', () => {
    const items = [box('a', 0, 0), box('b', 40, 10, 30), box('c', 100, 5)];
    expect(alignItems(items, ['a', 'b', 'c'], 'top').map((i) => i.y)).toEqual([0, 0, 0]);
    expect(alignItems(items, ['a', 'b'], 'right').map((i) => i.x + i.w)).toEqual([70, 70, 120]);
    const d = distributeItems(items, ['a', 'b', 'c'], 'x');
    expect(d.map((i) => i.x)).toEqual([0, 45, 100]);
    expect(restack(items, ['a'], 'front').map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });
});
