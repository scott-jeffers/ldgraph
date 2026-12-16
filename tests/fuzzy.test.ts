import { describe, expect, it } from 'vitest';
import { fuzzyScore, rank } from '../src/ui/fuzzy';

describe('Go to matching', () => {
  it('matches letters in order, across words', () => {
    expect(fuzzyScore('owa', 'One-way ANOVA')).not.toBeNull();
    expect(fuzzyScore('anova one', 'One-way ANOVA')).not.toBeNull();
    expect(fuzzyScore('xyz', 'One-way ANOVA')).toBeNull();
  });
  it('ranks whole words and word starts first', () => {
    const items = ['Show annotations', 'One-way ANOVA', 'Graph of Week 1'];
    expect(rank(items, 'anova', (s) => s)[0]).toBe('One-way ANOVA');
    expect(rank(items, 'wk1', (s) => s)).toEqual(['Graph of Week 1']);
  });
  it('uses keywords but prefers the name', () => {
    const items = [{ n: 'Export PNG', k: 'picture image' }, { n: 'Picture of the week', k: '' }];
    expect(rank(items, 'picture', (i) => i.n, (i) => i.k).map((i) => i.n)).toEqual(['Picture of the week', 'Export PNG']);
  });
  it('keeps the original order for an empty query', () => {
    expect(rank(['b', 'a'], '  ', (s) => s)).toEqual(['b', 'a']);
  });
});
