import { describe, expect, it } from 'vitest';
import { boundsOf, expandGroups, groupItems, itemsInBox, lockItems, mmText } from '../src/model/layoutItems';
import type { LayoutItem } from '../src/model/types';

const box = (id: string, x: number, y: number, w = 10, h = 10, more: Partial<LayoutItem> = {}): LayoutItem => ({ id, kind: 'graph', x, y, w, h, ...more });
const items = [box('a', 0, 0), box('b', 20, 0), box('c', 0, 20, 10, 10, { locked: true }), box('d', 20, 20)];

describe('editing free-form layouts', () => {
  it('a box dragged on the page chooses the unlocked items it touches, in any direction', () => {
    expect(itemsInBox(items, { x: -1, y: -1, w: 40, h: 12 })).toEqual(['a', 'b']);
    expect(itemsInBox(items, { x: 25, y: 25, w: -30, h: -30 })).toEqual(['a', 'b', 'd']);
    expect(itemsInBox(items, { x: 12, y: 12, w: 5, h: 5 })).toEqual([]);
  });
  it('groups are chosen together and can be undone', () => {
    const g = groupItems(items, ['a', 'd'], true);
    expect(g.find((i) => i.id === 'a')!.group).toBeTruthy();
    expect(g.find((i) => i.id === 'a')!.group).toBe(g.find((i) => i.id === 'd')!.group);
    expect(expandGroups(g, ['d'])).toEqual(['a', 'd']);
    expect(expandGroups(g, ['b'])).toEqual(['b']);
    const u = groupItems(g, ['a'], false);
    expect('group' in u.find((i) => i.id === 'a')!).toBe(false);
    expect(groupItems(items, ['a'], true)).toBe(items);
  });
  it('locks and unlocks', () => {
    const l = lockItems(items, ['a'], true);
    expect(l.find((i) => i.id === 'a')!.locked).toBe(true);
    expect('locked' in lockItems(l, ['a', 'c'], false).find((i) => i.id === 'c')!).toBe(false);
  });
  it('measures a selection and writes millimetres', () => {
    expect(boundsOf([items[0], items[3]])).toEqual({ x: 0, y: 0, w: 30, h: 30 });
    expect(boundsOf([])).toBeNull();
    expect(mmText(12)).toBe('12');
    expect(mmText(12.34)).toBe('12.3');
  });
});
