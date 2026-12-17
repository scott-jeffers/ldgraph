import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';

describe('one point with its own look', () => {
  it('colors, reshapes and labels one column value only', () => {
    const t = newTable('column', 'T', { datasets: 1, rows: 3 });
    t.datasets[0].values = [[1], [2], [3]];
    const g = newGraph(t);
    g.options.showPoints = true;
    const before = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    g.options.pointLook = { [`${t.datasets[0].id}:2:0`]: { color: '#D23F74', shape: 'diamond', label: 'Outlier' } };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toMatch(/fill="#D23F74"[^>]*data-el="point" data-i="0" data-v="3"/);
    expect(svg).not.toMatch(/fill="#D23F74"[^>]*data-el="point" data-i="0" data-v="1"/);
    expect(svg).toContain('data-el="point-label"');
    expect(svg).toContain('>Outlier</text>');
    expect(before).not.toContain('point-label');
  });
  it('marks an XY mean by its row, and drops bad colors and shapes', () => {
    const t = newTable('xy', 'T', { datasets: 1, rows: 3 });
    t.x = [1, 2, 3];
    t.datasets[0].values = [[1, 3], [2, 4], [5, 7]];
    const g = newGraph(t);
    g.options.pointLook = { [`${t.datasets[0].id}:1`]: { color: '#2b3a67', label: 'here' }, [`${t.datasets[0].id}:0`]: { color: 'red', shape: 'star' as never } };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toMatch(/fill="#2b3a67"[^>]*data-x="2" data-v="3"/);
    expect(svg).not.toContain('fill="red"');
    expect(svg).toContain('>here</text>');
  });
});

describe('golden link with point looks', () => {
  it('keeps reading pointLook', async () => {
    const { readFileSync } = await import('node:fs');
    const { decodeProject } = await import('../src/io/shareLink');
    const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.111.0-points.txt', 'utf8').trim());
    const looks = Object.values(p.graphs[0].options.pointLook ?? {});
    expect(looks).toContainEqual({ color: '#d23f74', shape: 'diamond', label: 'first' });
    expect(looks).toContainEqual({ label: 'mean' });
  });
});
