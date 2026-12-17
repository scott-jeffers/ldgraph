import { describe, expect, it } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import { flattenNestedSvgs } from '../src/graph/exportGraph';

const parse = (s: string) => new DOMParser().parseFromString(s, 'image/svg+xml').documentElement as unknown as Element;

describe('flattenNestedSvgs (layout pages in PDF)', () => {
  it('turns a nested panel into a group placed and scaled like the panel', () => {
    const root = parse(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><g><svg x="200" y="100" width="200" height="100" viewBox="0 0 400 200"><svg width="85mm" height="40mm" viewBox="0 0 400 200" font-family="Arial"><rect width="400" height="200"/></svg></svg></g></svg>',
    );
    flattenNestedSvgs(root);
    expect(root.getElementsByTagName('svg').length).toBe(0);
    const gs = Array.from(root.getElementsByTagName('g'));
    expect(gs[1].getAttribute('transform')).toBe('translate(200 100) translate(0 0) scale(0.5 0.5) translate(0 0)');
    // A nested picture sized in mm fills the box it sits in.
    expect(gs[2].getAttribute('transform')).toBe('translate(0 0) translate(0 0) scale(1 1) translate(0 0)');
    expect(gs[2].getAttribute('font-family')).toBe('Arial');
    expect(gs[2].getElementsByTagName('rect').length).toBe(1);
  });
  it('centres a picture with a different shape (xMidYMid meet)', () => {
    const root = parse('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><svg width="300" height="100" viewBox="0 0 100 100"/></svg>');
    flattenNestedSvgs(root);
    expect(root.getElementsByTagName('g')[0].getAttribute('transform')).toBe('translate(0 0) translate(100 0) scale(1 1) translate(0 0)');
  });
});
