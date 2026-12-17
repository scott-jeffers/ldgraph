import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';
import { legendPatch } from '../src/menu/graphMenus';

function draw(legendLook?: object) {
  const t = newTable('xy', 'T', { datasets: 4, rows: 2 });
  t.x = [1, 2];
  t.datasets.forEach((d, k) => (d.values = [[1 + k], [2 + k]]));
  const g = newGraph(t);
  if (legendLook) g.options.legendLook = legendLook;
  return renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
}
const itemX = (svg: string) => [...svg.matchAll(/data-el="legend-item"[^>]*/g)].length && [...svg.matchAll(/transform="translate\(([\d.]+),([\d.]+)\)" data-el="legend-item"/g)].map((m) => +m[1]);

describe('legend looks', () => {
  it('draws no box by default and one when asked', () => {
    expect(draw()).not.toContain('data-legend-frame');
    expect(draw({ frame: true })).toContain('data-legend-frame');
  });
  it('lays items out in two columns', () => {
    expect(new Set(itemX(draw()) as number[]).size).toBe(1);
    expect(new Set(itemX(draw({ columns: 2 })) as number[]).size).toBe(2);
  });
  it('sets its own text size', () => {
    expect(draw({ pt: 12 })).toMatch(/<text x="19" dy="0.32em" font-size="16"/);
  });
  it('drops empty looks', () => {
    expect(legendPatch({ legendLook: { frame: true } } as never, { frame: false })).toBeUndefined();
  });
});

describe('golden link with error bar and legend looks', () => {
  it('keeps reading errorBar, errorDir and legendLook', async () => {
    const { readFileSync } = await import('node:fs');
    const { decodeProject } = await import('../src/io/shareLink');
    const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.112.0-errors-legend.txt', 'utf8').trim());
    const g = p.graphs[0];
    const id = p.tables.find((x) => x.id === g.tableId)!.datasets[0].id;
    expect(g.options.series?.[id]).toMatchObject({ errorBar: 'sem', errorDir: 'up' });
    expect(g.options.legendLook).toEqual({ frame: true, columns: 2, pt: 7 });
  });
});
