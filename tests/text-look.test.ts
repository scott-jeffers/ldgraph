import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { GraphSVG } from '../src/graph/GraphSVG';
import { textPartOf } from '../src/menu/graphMenus';

function graph() {
  const t = newTable('column', 'T', { datasets: 2, rows: 3 });
  t.datasets[0].values = [[1], [2], [3]];
  t.datasets[1].values = [[2], [3], [4]];
  const g = newGraph(t);
  g.options.title = 'Growth';
  g.options.xTitle = 'Group';
  g.options.yTitle = 'Height';
  return { t, g };
}

describe('text looks for each kind of graph text', () => {
  it('keeps titles bold and ticks plain by default', () => {
    const { t, g } = graph();
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toMatch(/font-weight="700"[^>]*data-el="title"/);
    expect(svg).toMatch(/font-weight="700"[^>]*data-el="y-title"/);
    expect(svg).not.toMatch(/data-el="axis-y"[^>]*font-weight/);
  });
  it('sets bold, italic, color and axis title size per kind', () => {
    const { t, g } = graph();
    g.options.textLook = { title: { bold: false, color: '#D23F74' }, yTitle: { italic: true }, ticks: { bold: true, color: '#555555' } };
    g.options.labelPt = 14;
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toMatch(/font-weight="400" fill="#D23F74" data-el="title"/);
    expect(svg).toMatch(/font-style="italic"[^>]*data-el="y-title"/);
    expect(svg).toMatch(/data-el="axis-y" tabindex="-1" font-weight="700" fill="#555555"/);
    expect(svg).toMatch(/font-size="18\.66\d*"[^>]*data-el="y-title"/);
  });
  it('ignores colors that are not #rrggbb', () => {
    const { t, g } = graph();
    g.options.textLook = { title: { color: 'red;evil' } };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).not.toContain('evil');
  });
  it('finds the kind of text a right-click landed on', () => {
    expect(textPartOf({ el: 'title' })).toBe('title');
    expect(textPartOf({ el: 'axis-y', title: 'y' })).toBe('yTitle');
    expect(textPartOf({ el: 'axis-x', title: 'x' })).toBe('xTitle');
    expect(textPartOf({ el: 'axis-x' })).toBe('ticks');
    expect(textPartOf({ el: 'legend-item', i: 1 })).toBe('legend');
    expect(textPartOf({ el: 'series', i: 0 })).toBeNull();
  });
});

describe('golden link with text looks', () => {
  it('keeps reading labelPt and textLook', async () => {
    const { readFileSync } = await import('node:fs');
    const { decodeProject } = await import('../src/io/shareLink');
    const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.110.0-samples.txt', 'utf8').trim());
    expect(p.graphs[0].options.labelPt).toBe(11);
    expect(p.graphs[0].options.textLook?.title).toEqual({ italic: true, color: '#1f6fb2' });
  });
});
