import { describe, expect, it } from 'vitest';
import { centerOnPage, sizeItems } from '../src/model/layoutItems';
import type { LayoutItem } from '../src/model/types';
import { emptyProject, newGraph, newTable } from '../src/model/factory';
import { PNG_LINK_KEY, addPngText, graphLink, graphProject, linkInPicture, readPngText, svgWithLink } from '../src/io/pngLink';
import { decodeProject } from '../src/io/shareLink';
import { REPORT_TEMPLATES, newReport, outerSvgs, reportHtml } from '../src/io/report';

const box = (id: string, x: number, y: number, w: number, h: number, locked = false): LayoutItem => ({ id, kind: 'graph', graphId: id, x, y, w, h, locked });

describe('layout sizing and centering', () => {
  const items = [box('a', 0, 0, 40, 30), box('b', 50, 0, 80, 60), box('c', 0, 70, 20, 10)];
  it('makes items the size of the first, smallest or largest', () => {
    expect(sizeItems(items, ['b', 'a'], 'first').map((i) => [i.w, i.h])).toEqual([[80, 60], [80, 60], [20, 10]]);
    expect(sizeItems(items, ['a', 'b', 'c'], 'smallest').every((i) => i.w === 20 && i.h === 10)).toBe(true);
    expect(sizeItems(items, ['a', 'b', 'c'], 'largest').every((i) => i.w === 80 && i.h === 60)).toBe(true);
  });
  it('matches only width or only height', () => {
    const w = sizeItems(items, ['a', 'c'], 'width');
    expect(w.map((i) => [i.w, i.h])).toEqual([[40, 30], [80, 60], [40, 10]]);
    const h = sizeItems(items, ['a', 'c'], 'height');
    expect(h.map((i) => [i.w, i.h])).toEqual([[40, 30], [80, 60], [20, 30]]);
  });
  it('leaves locked items alone and needs two items', () => {
    const locked = [box('a', 0, 0, 40, 30), box('b', 0, 0, 10, 10, true)];
    expect(sizeItems(locked, ['a', 'b'], 'smallest')[1]).toEqual(locked[1]);
    expect(sizeItems(items, ['a'], 'largest')).toBe(items);
  });
  it('centers the chosen group on the page, keeping their spacing', () => {
    const out = centerOnPage(items, ['a', 'b'], { widthMm: 200, heightMm: 100 });
    // a and b span 0..130 by 0..60; centered they span 35..165 by 20..80.
    expect(out[0]).toMatchObject({ x: 35, y: 20 });
    expect(out[1]).toMatchObject({ x: 85, y: 20 });
    expect(out[2]).toEqual(items[2]);
    expect(centerOnPage(items, ['c'], { widthMm: 200, heightMm: 100 }, 'x')[2]).toMatchObject({ x: 90, y: 70 });
  });
});

function project() {
  const p = emptyProject();
  const t = newTable('column', 'Plant growth', { datasets: 2, rows: 3 });
  t.datasets.forEach((d, i) => (d.values = [[1 + i], [2 + i], [3.5 + i]]));
  const other = newTable('column', 'Unrelated', { datasets: 1, rows: 2 });
  p.tables.push(t, other);
  const g = newGraph(t);
  p.graphs.push(g, newGraph(other));
  p.analyses.push({ id: 'a1', name: 'Unpaired t test', type: 'ttest', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} });
  return { p, t, g };
}

describe('graph pictures that carry their link', () => {
  // A 1x1 PNG.
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

  it('writes and reads a PNG text chunk', () => {
    const out = addPngText(png, PNG_LINK_KEY, 'https://example.test/app/#share=1.abc');
    expect(out.length).toBeGreaterThan(png.length);
    expect(readPngText(out, PNG_LINK_KEY)).toBe('https://example.test/app/#share=1.abc');
    expect(readPngText(png, PNG_LINK_KEY)).toBeNull();
  });

  it('keeps just the graph, its table and nothing unrelated', () => {
    const { p, t, g } = project();
    const sub = graphProject(p, g.id)!;
    expect(sub.graphs.map((x) => x.id)).toEqual([g.id]);
    expect(sub.tables.map((x) => x.id)).toEqual([t.id]);
    expect(sub.analyses).toEqual([]);
    const link = graphLink(p, g.id)!;
    const back = decodeProject(link.slice(link.indexOf('#')));
    expect(back.graphs[0].id).toBe(g.id);
    expect(back.tables[0].datasets[1].values).toEqual(t.datasets[1].values);
  });

  it('finds the link in an exported PNG or SVG file', async () => {
    const link = 'https://example.test/app/#share=1.xyz&more';
    const pngFile = new File([addPngText(png, PNG_LINK_KEY, link) as BlobPart], 'g.png', { type: 'image/png' });
    expect(await linkInPicture(pngFile)).toBe(link);
    const svg = svgWithLink('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect/></svg>', link);
    expect(svg).toContain('<metadata id="ldgraph-link">');
    expect(await linkInPicture(new File([svg], 'g.svg', { type: 'image/svg+xml' }))).toBe(link);
    expect(await linkInPicture(new File([png as BlobPart], 'plain.png', { type: 'image/png' }))).toBeNull();
  });
});

describe('reports', () => {
  it('builds every template from the project', () => {
    const { p } = project();
    for (const tp of REPORT_TEMPLATES) {
      const r = newReport(p, tp.id);
      expect(r.blocks.length).toBeGreaterThan(0);
      const html = reportHtml(p, r);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).not.toContain('class="err"');
    }
    const full = reportHtml(p, newReport(p, 'full'));
    expect(full).toContain('Plant growth');
    expect(full).toContain('Unpaired t test');
    expect(full).toContain('<svg');
    const methods = newReport(p, 'methods');
    expect(methods.blocks.find((b) => b.kind === 'text')!.text).toMatch(/two-tailed/);
  });

  it('skips parts whose sheet was deleted', () => {
    const { p } = project();
    const html = reportHtml(p, { id: 'r', name: 'R', blocks: [{ id: 'x', kind: 'graph', ref: 'gone' }, { id: 'y', kind: 'heading', text: 'Still here' }] });
    expect(html).toContain('Still here');
  });

  it('finds outer SVGs when layouts nest one per panel', () => {
    const html = '<p>a</p><svg a><svg b><rect/></svg><svg c></svg></svg><svg d/><svg e><g/></svg>';
    expect(outerSvgs(html)).toEqual(['<svg a><svg b><rect/></svg><svg c></svg></svg>', '<svg e><g/></svg>']);
  });
});
