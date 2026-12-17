import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { deleteTemplate, saveTemplate, savedTemplates, TEMPLATE_GROUPS, templatePatch } from '../src/graph/template';
import { graphQuickBar } from '../src/menu/graphMenus';
import { GraphSVG } from '../src/graph/GraphSVG';
import type { GraphOptions } from '../src/model/types';

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

function pair() {
  const a = newTable('xy', 'A', { datasets: 2, rows: 3 });
  a.x = [1, 2, 3];
  a.datasets[0].values = [[1], [2], [3]];
  a.datasets[1].values = [[2], [3], [4]];
  const b = newTable('xy', 'B', { datasets: 2, rows: 3 });
  b.x = [1, 2, 3];
  b.datasets[0].values = [[5], [6], [7]];
  b.datasets[1].values = [[1], [1], [2]];
  const src = newGraph(a);
  src.options = { ...src.options, widthMm: 150, fontPt: 12, title: 'Source title', yMin: 0, yMax: 99, lineWidth: 3, palette: 'okabe' as GraphOptions['palette'], series: { [a.datasets[1].id]: { color: '#123456', hidden: true } }, hiddenPoints: ['x:1'] };
  return { a, b, src };
}

describe('template picker', () => {
  const all = (ids: string[]) => new Set(ids as never[]);

  it('copies only the ticked parts', () => {
    const { a, b, src } = pair();
    const p = templatePatch(src.options, a, b, all(['size', 'lines']));
    expect(p.widthMm).toBe(150);
    expect(p.lineWidth).toBe(3);
    expect(p.fontPt).toBeUndefined();
    expect('title' in p).toBe(false);
    expect('yMin' in p).toBe(false);
  });

  it('copies titles and ranges only when asked, and never data choices', () => {
    const { a, b, src } = pair();
    const p = templatePatch(src.options, a, b, all(TEMPLATE_GROUPS.map((g) => g.id)));
    expect(p.title).toBe('Source title');
    expect(p.yMax).toBe(99);
    expect(p.hiddenPoints).toBeUndefined();
    // Data set looks match by position, without the hidden flag.
    expect(p.series).toEqual({ [b.datasets[1].id]: { color: '#123456' } });
    expect(TEMPLATE_GROUPS.find((g) => g.id === 'titles')!.on).toBe(false);
  });

  it('keeps saved templates in the browser, styles by position', () => {
    const { a, b, src } = pair();
    const tpl = saveTemplate('Lab style', src, a);
    expect(savedTemplates().map((x) => x.name)).toContain('Lab style');
    expect(tpl.options.series).toEqual({ '1': { color: '#123456', hidden: true } });
    expect(tpl.options.hiddenPoints).toBeUndefined();
    const p = templatePatch(tpl.options, undefined, b, all(['colors']), tpl.kind);
    expect(p.series).toEqual({ [b.datasets[1].id]: { color: '#123456' } });
    deleteTemplate(tpl.id);
    expect(savedTemplates().some((x) => x.id === tpl.id)).toBe(false);
  });
});

describe('quick bar', () => {
  it('offers colors, shapes and sizes for a data set, and they apply at once', () => {
    const { a, src } = pair();
    let g = src;
    const set = (p: Partial<GraphOptions>) => (g = { ...g, options: { ...g.options, ...p } });
    const bar = graphQuickBar(() => ({ graph: g, table: a, set, openFormat: () => {} }), { el: 'series', i: 0 });
    const groups = bar();
    expect(groups.map((x) => x.label)).toEqual(['Color', 'Marker shape', 'Sizes']);
    const swatch = groups[0].controls[3];
    if (swatch.kind !== 'swatch') throw new Error('swatch');
    swatch.run();
    expect(g.options.series?.[a.datasets[0].id]?.color).toBe(swatch.color);
    // The bar is rebuilt from the graph as it is now.
    const again = bar()[0].controls[3];
    expect(again.kind === 'swatch' && again.on).toBe(true);
    const line = bar()[2].controls[0];
    if (line.kind !== 'step') throw new Error('step');
    line.inc!();
    expect(g.options.series?.[a.datasets[0].id]?.lineWidth).toBeGreaterThan(3);
  });

  it('offers text size on a title', () => {
    const { a, src } = pair();
    const groups = graphQuickBar(() => ({ graph: src, table: a, set: () => {}, openFormat: () => {} }), { el: 'title' })();
    const c = groups[0].controls[0];
    expect(c.kind === 'step' && c.label).toBe('Title');
  });
});

describe('legend entries move on their own', () => {
  it('draws a moved entry offset inside the legend', () => {
    const { a, src } = pair();
    const g = { ...src, options: { ...src.options, series: {}, legendMoved: { i1: [0.1, 0] as [number, number] } } };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: a, graph: g }));
    const entry = svg.match(/<g transform="([^"]*)" data-el="legend-item" data-i="1"/);
    expect(entry?.[1]).toMatch(/^translate\(\d+(\.\d+)?,0\.00\) translate/);
  });
});
