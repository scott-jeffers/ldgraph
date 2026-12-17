import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';
import type { SeriesStyle } from '../src/model/types';

function xy(style?: SeriesStyle) {
  const t = newTable('xy', 'T', { datasets: 2, rows: 2 });
  t.x = [1, 2];
  t.datasets[0].values = [[1, 3], [2, 6]];
  t.datasets[1].values = [[1, 3], [2, 6]];
  const g = newGraph(t);
  g.options.errorBar = 'sd';
  if (style) g.options.series = { [t.datasets[0].id]: style };
  return renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
}
/** Vertical error bar lines of one data set's color: [y1, y2] pairs. */
function bars(svg: string, color: string) {
  const out: number[][] = [];
  const re = new RegExp(`<g stroke="${color}" stroke-width="[^"]+"><line x1="[^"]+" x2="[^"]+" y1="([^"]+)" y2="([^"]+)"`, 'g');
  for (const m of svg.matchAll(re)) out.push([+m[1], +m[2]]);
  return out;
}

describe('error bars per data set', () => {
  it('draws above only, leaving the other data set both ways', () => {
    const both = xy();
    const up = xy({ errorDir: 'up' });
    const c0 = both.match(/data-el="series" data-i="0"[^]*?stroke="(#[0-9A-Fa-f]{6})"/)![1];
    const b = bars(both, c0);
    const u = bars(up, c0);
    expect(b.length).toBe(2);
    expect(u.length).toBe(2);
    // Above only: the lower end sits at the mean, so the bar is half as long.
    for (let k = 0; k < 2; k++) expect(Math.abs(u[k][0] - u[k][1])).toBeCloseTo(Math.abs(b[k][0] - b[k][1]) / 2, 1);
  });
  it('uses its own kind: SEM is shorter than the graph SD, none draws nothing', () => {
    const both = xy();
    const c0 = both.match(/data-el="series" data-i="0"[^]*?stroke="(#[0-9A-Fa-f]{6})"/)![1];
    const sem = bars(xy({ errorBar: 'sem' }), c0);
    const sd = bars(both, c0);
    expect(Math.abs(sem[0][0] - sem[0][1])).toBeLessThan(Math.abs(sd[0][0] - sd[0][1]));
    expect(bars(xy({ errorBar: 'none' }), c0).length).toBe(0);
  });
});
