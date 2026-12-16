import { describe, expect, it } from 'vitest';
import { describeChoice } from '../src/model/layoutItems';
import { probeRing } from '../src/graph/selection';
import type { LayoutItem } from '../src/model/types';

const it0 = (id: string, more: Partial<LayoutItem>): LayoutItem => ({ id, kind: 'graph', x: 10, y: 5, w: 80, h: 60, ...more });

describe('screen-reader readout of the choice on a layout', () => {
  const items = [
    it0('a', { graphId: 'g1' }),
    it0('b', { kind: 'text', text: 'Figure 2', x: 100, w: 40, h: 8, group: 'p', locked: true }),
    it0('c', { kind: 'picture', alt: 'Western blot', x: 100, y: 20, w: 40, h: 30, group: 'p' }),
  ];
  const name = (id: string) => (id === 'g1' ? 'Decay' : undefined);
  it('names one item with its place and size', () => {
    expect(describeChoice(items, ['a'], name)).toBe('Chosen: graph Decay. At 10, 5 mm, 80 × 60 mm.');
  });
  it('counts several, says when they are a group and when some are locked', () => {
    expect(describeChoice(items, ['b', 'c'], name)).toBe('Chosen: 2 items: text “Figure 2”, picture “Western blot”, grouped, some locked. At 100, 5 mm, 40 × 45 mm.');
  });
  it('says when nothing is chosen', () => {
    expect(describeChoice(items, [], name)).toBe('Nothing chosen.');
  });
});

describe('finding a small part under a fingertip', () => {
  it('probes nearest first, all round, within the radius', () => {
    const ring = probeRing(14);
    expect(ring).toHaveLength(16);
    expect(Math.hypot(...ring[0])).toBeCloseTo(7, 0);
    expect(Math.max(...ring.map((p) => Math.hypot(...p)))).toBeLessThanOrEqual(14.5);
    expect(new Set(ring.map((p) => p.join())).size).toBe(16);
  });
});
