import { describe, expect, it } from 'vitest';
import { resizePlotBy } from '../src/graph/resize';
import { formatSpot, selName } from '../src/graph/selection';
import type { DataTable } from '../src/model/types';

describe('resizing only the plot area', () => {
  const graph = { w: 85, h: 65 };
  const plot = { w: 54.5, h: 47.6 };
  it('grows the graph by the same amount, so labels keep their room', () => {
    const r = resizePlotBy(graph, plot, 'e', 12, 0, true);
    expect(r).toMatchObject({ w: 97, h: 65, plotW: 66.5, plotH: 47.6 });
  });
  it('keeps the plot shape on a corner drag when asked', () => {
    const r = resizePlotBy(graph, { w: 50, h: 40 }, 'se', 10, 0, true);
    expect(r.w - graph.w).toBe(10);
    expect(r.h - graph.h).toBe(8);
  });
  it('never makes the plot smaller than 10 mm or the graph bigger than 250 mm', () => {
    expect(resizePlotBy(graph, plot, 'w', 100, 0, false).plotW).toBeGreaterThanOrEqual(10);
    expect(resizePlotBy(graph, plot, 'e', 500, 0, false).w).toBe(250);
  });
  it('is named and edited under Size', () => {
    const t = { kind: 'xy', datasets: [] } as unknown as DataTable;
    expect(selName({ el: 'plot' }, t)).toBe('Plot area');
    expect(formatSpot({ el: 'plot' }, t)).toEqual({ section: 'size' });
  });
});
