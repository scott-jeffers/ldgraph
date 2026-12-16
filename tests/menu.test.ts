import { describe, expect, it } from 'vitest';
import { findByPrefix, first, formatShortcut, last, placeAtPoint, placeBeside, SEP, step, tidy, wantsNativeMenu, type MenuEntry } from '../src/menu/model';

const run = () => {};
const items: MenuEntry[] = [
  { label: 'Open', run },
  SEP,
  { label: 'Copy', run },
  { label: 'Cut', run, disabled: 'Nothing selected' },
  SEP,
  { label: 'Delete', run },
];

describe('right-click menu model', () => {
  it('drops empty entries and stray separators', () => {
    const t = tidy([SEP, false, { label: 'A', run }, SEP, SEP, null, { label: 'B', run }, SEP, { kind: 'sub', label: 'Empty', items: [false, SEP] }]);
    expect(t.map((e) => (e.kind === 'sep' ? '-' : e.label))).toEqual(['A', '-', 'B']);
  });

  it('moves over separators, wraps, and keeps disabled items reachable', () => {
    expect(first(items)).toBe(0);
    expect(last(items)).toBe(5);
    expect(step(items, 0, 1)).toBe(2);
    expect(step(items, 2, 1)).toBe(3);
    expect(step(items, 5, 1)).toBe(0);
    expect(step(items, 0, -1)).toBe(5);
    expect(step([SEP], 0, 1)).toBe(-1);
  });

  it('finds items by typed letters, cycling on a repeated letter', () => {
    expect(findByPrefix(items, 0, 'c')).toBe(2);
    expect(findByPrefix(items, 2, 'c')).toBe(3);
    expect(findByPrefix(items, 3, 'c')).toBe(2);
    expect(findByPrefix(items, 0, 'cu')).toBe(3);
    expect(findByPrefix(items, 0, 'z')).toBe(-1);
  });

  it('writes shortcuts the way each platform does', () => {
    expect(formatShortcut('Mod+C', false)).toBe('Ctrl+C');
    expect(formatShortcut('Mod+Shift+C', false)).toBe('Ctrl+Shift+C');
    expect(formatShortcut('Mod+C', true)).toBe('⌘C');
    expect(formatShortcut('Mod+Shift+C', true)).toBe('⇧⌘C');
    expect(formatShortcut('Alt+Up', true)).toBe('⌥↑');
    expect(formatShortcut('Del', false)).toBe('Del');
    expect(formatShortcut('F2', true)).toBe('F2');
  });

  it('keeps menus on screen', () => {
    expect(placeAtPoint(100, 100, 200, 300, 1000, 800)).toEqual({ left: 100, top: 100 });
    // Flips left and up near the bottom-right corner.
    expect(placeAtPoint(950, 700, 200, 300, 1000, 800)).toEqual({ left: 750, top: 400 });
    // Clamped when it fits neither way.
    expect(placeAtPoint(50, 50, 200, 900, 1000, 800).top).toBe(6);
    const parent = { x: 700, y: 100, w: 220, h: 200 };
    expect(placeBeside({ x: 700, y: 150, w: 220, h: 28 }, parent, 200, 100, 1300, 800).left).toBe(918);
    expect(placeBeside({ x: 700, y: 150, w: 220, h: 28 }, parent, 200, 100, 1000, 800).left).toBe(502);
  });

  it('leaves the browser menu on text fields and links only', () => {
    expect(wantsNativeMenu('INPUT', {})).toBe(true);
    expect(wantsNativeMenu('input', { type: 'number' })).toBe(true);
    expect(wantsNativeMenu('input', { type: 'checkbox' })).toBe(false);
    expect(wantsNativeMenu('TEXTAREA', {})).toBe(true);
    expect(wantsNativeMenu('a', { href: true })).toBe(true);
    expect(wantsNativeMenu('a', {})).toBe(false);
    expect(wantsNativeMenu('div', { editable: true })).toBe(true);
    expect(wantsNativeMenu('button', {})).toBe(false);
  });
});

import { resultTabTSV } from '../src/io/resultsText';

describe('copying a results table', () => {
  it('writes one row per line and one cell per tab', () => {
    const tsv = resultTabTSV(
      {
        name: 'Results',
        rows: [
          { label: 'Unpaired t test', section: true },
          { label: 'P value', value: '0.0123' },
          { label: 'Mean of A\tB', value: '4.5\n' },
        ],
      },
      't test',
    );
    expect(tsv).toBe('Unpaired t test\nP value\t0.0123\nMean of A B\t4.5');
    const multi = resultTabTSV({ name: 'Comparisons', columns: ['Diff', 'P'], rows: [{ label: 'A vs B', values: ['1.2', '0.03'] }] }, 'Tukey');
    expect(multi).toBe('Tukey\tDiff\tP\nA vs B\t1.2\t0.03');
  });
});
