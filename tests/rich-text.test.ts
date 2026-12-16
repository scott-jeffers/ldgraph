import { describe, expect, it } from 'vitest';
import { hasRich, parseRich, plainText, rich, tagForKey, toggleTag } from '../src/graph/richText';
import { isValidElement, type ReactElement } from 'react';

describe('rich text in graph labels', () => {
  it('leaves plain labels exactly as they were', () => {
    expect(hasRich('Dry weight (g)')).toBe(false);
    expect(rich('Dry weight (g)', 10)).toBe('Dry weight (g)');
    expect(rich('a < b > c', 10)).toBe('a < b > c');
  });
  it('splits a label into styled runs', () => {
    expect(parseRich('IC<sub>50</sub> of <i>E. coli</i> (<b>µM</b>)')).toEqual([
      { text: 'IC', b: false, i: false, shift: 0 },
      { text: '50', b: false, i: false, shift: -1 },
      { text: ' of ', b: false, i: false, shift: 0 },
      { text: 'E. coli', b: false, i: true, shift: 0 },
      { text: ' (', b: false, i: false, shift: 0 },
      { text: 'µM', b: true, i: false, shift: 0 },
      { text: ')', b: false, i: false, shift: 0 },
    ]);
    expect(parseRich('<B>x</b>y')[0]).toMatchObject({ text: 'x', b: true });
  });
  it('raises and returns to the line with numeric offsets', () => {
    const out = rich('10<sup>6</sup> cells', 10) as ReactElement<{ dy?: number; fontSize?: number }>[];
    expect(out).toHaveLength(3);
    expect(out.every((e) => isValidElement(e))).toBe(true);
    expect(out[0].props.dy).toBeUndefined();
    expect(out[1].props.dy).toBe(-3.6);
    expect(out[1].props.fontSize).toBe(7);
    expect(out[2].props.dy).toBe(3.6);
  });
  it('strips tags for measuring and screen readers', () => {
    expect(plainText('CO<sub>2</sub> (<i>%</i>)')).toBe('CO2 (%)');
  });
  it('wraps a selection in a tag and takes it off again', () => {
    const on = toggleTag('Ca2+ flux', 2, 4, 'sup');
    expect(on).toEqual({ value: 'Ca<sup>2+</sup> flux', start: 7, end: 9 });
    expect(toggleTag(on.value, on.start, on.end, 'sup')).toEqual({ value: 'Ca2+ flux', start: 2, end: 4 });
    expect(toggleTag('<b>x</b>', 0, 8, 'b')).toEqual({ value: 'x', start: 0, end: 1 });
  });
  it('uses the word-processor shortcuts', () => {
    const k = (key: string, shiftKey = false) => tagForKey({ key, ctrlKey: true, metaKey: false, shiftKey });
    expect(k('b')).toBe('b');
    expect(k('i')).toBe('i');
    expect(k('.')).toBe('sup');
    expect(k(',')).toBe('sub');
    expect(k('=')).toBeNull(); // canvas zoom
    expect(tagForKey({ key: 'b', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });
});
