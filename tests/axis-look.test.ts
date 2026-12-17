import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';

function draw(kind: 'column' | 'xy', axisLook?: object) {
  const t = newTable(kind, 'T', { datasets: 1, rows: 4 });
  t.datasets[0].values = [[1], [2], [3], [4]];
  if (kind === 'xy') t.x = [1, 2, 3, 4];
  const g = newGraph(t);
  if (axisLook) g.options.axisLook = axisLook;
  return renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
}

describe('axis looks', () => {
  it('draws thin black axes with ticks out and no grid by default', () => {
    const svg = draw('column');
    expect(svg).not.toContain('data-grid');
    expect(svg).not.toContain('data-frame');
    expect(svg).toMatch(/<line x1="0" x2="-4" stroke="#000" stroke-width="1.1"/);
  });
  it('sets thickness, color, ticks in, gridlines, frame and background', () => {
    const svg = draw('xy', { width: 2, color: '#1f6fb2', ticks: 'in', grid: true, xGrid: true, frame: true, background: '#f3f3f7' });
    expect(svg).toContain('stroke="#1f6fb2" stroke-width="2.6666666666666665"');
    expect(svg).toMatch(/data-grid="y"/);
    expect(svg).toMatch(/data-grid="x"/);
    expect(svg).toContain('data-frame');
    expect(svg).toContain('fill="#f3f3f7"');
    expect(svg).toMatch(/<line x1="4" x2="0" /);
  });
  it('leaves ticks off and ignores bad colors', () => {
    const svg = draw('column', { ticks: 'none', color: 'url(#x)', background: 'red' });
    expect(svg).not.toContain('url(#x)');
    expect(svg).not.toContain('fill="red"');
    expect(svg).toMatch(/<line x1="0" x2="0" stroke="#000"/);
  });
});

describe('golden link with axis looks', () => {
  it('keeps reading axisLook', async () => {
    const { readFileSync } = await import('node:fs');
    const { decodeProject } = await import('../src/io/shareLink');
    const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.110.0-axes.txt', 'utf8').trim());
    expect(p.graphs[0].options.axisLook).toEqual({ width: 1.5, color: '#2b3a67', ticks: 'in', grid: true, xGrid: true, frame: true, background: '#f4f5f9' });
    expect(p.graphs[1].options.axisLook).toEqual({ ticks: 'none' });
  });
});
