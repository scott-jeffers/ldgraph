import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';
import type { SeriesStyle } from '../src/model/types';

function col(style?: SeriesStyle) {
  const t = newTable('column', 'T', { datasets: 2, rows: 3 });
  t.datasets[0].values = [[1], [2], [3]];
  t.datasets[1].values = [[2], [3], [4]];
  const g = newGraph(t);
  g.options.showPoints = true;
  if (style) g.options.series = { [t.datasets[0].id]: style };
  return renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
}
const firstPoint = (svg: string, i: number) => svg.match(new RegExp(`<path d="([^"]+)"[^>]*data-el="point" data-i="${i}"`))![0];

describe('per data set marker size and fill', () => {
  it('draws one data set larger and see-through, leaving the other alone', () => {
    const plain = col();
    const big = col({ markerScale: 2, fillOpacity: 0.5 });
    expect(firstPoint(big, 0).length).toBeGreaterThan(0);
    expect(firstPoint(big, 0)).toContain('fill-opacity="0.5"');
    expect(firstPoint(plain, 0)).not.toContain('fill-opacity');
    expect(firstPoint(big, 0)).not.toBe(firstPoint(plain, 0));
    expect(firstPoint(big, 1)).toBe(firstPoint(plain, 1));
  });
  it('keeps sizes and fills in range', () => {
    const svg = col({ markerScale: 99, fillOpacity: 7 });
    expect(firstPoint(svg, 0)).toContain('fill-opacity="1"');
    expect(svg).toBe(col({ markerScale: 2.5, fillOpacity: 1 }));
  });
});

describe('fitted curve style per data set', () => {
  it('uses its own thickness and pattern, apart from the line', () => {
    const t = newTable('xy', 'T', { datasets: 1, rows: 4 });
    t.x = [1, 2, 3, 4];
    t.datasets[0].values = [[1], [2], [3], [4]];
    const g = newGraph(t);
    const fit = { tabs: [], curves: [{ datasetIndex: 0, f: (x: number) => x }] } as never;
    const draw = () => renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g, fit }));
    expect(draw()).toMatch(/<g data-el="curve"[^]*?stroke-width="8"[^]*?stroke-width="1.5"/);
    g.options.series = { [t.datasets[0].id]: { fitWidth: 3, fitDash: 'dash' } };
    const svg = draw();
    expect(svg).toMatch(/<g data-el="curve"[^]*?stroke-width="8"[^]*?stroke-width="4" stroke-dasharray/);
  });
});

describe('golden link with data set looks', () => {
  it('keeps reading markerScale, fillOpacity, fitWidth and fitDash', async () => {
    const { readFileSync } = await import('node:fs');
    const { decodeProject } = await import('../src/io/shareLink');
    const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.110.0-series.txt', 'utf8').trim());
    const g = p.graphs[0];
    const id = p.tables.find((x) => x.id === g.tableId)!.datasets[0].id;
    expect(g.options.series?.[id]).toMatchObject({ markerScale: 1.6, fillOpacity: 0.5, fitWidth: 2, fitDash: 'dash' });
  });
});
