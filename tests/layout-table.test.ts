import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { emptyProject, newTable } from '../src/model/factory';
import { layoutTableData, tableSourceKey, tableSources } from '../src/model/layoutTable';
import { layoutTableSvg } from '../src/graph/layoutTableDraw';
import type { LayoutItem } from '../src/model/types';

function project() {
  const p = emptyProject();
  const t = newTable('column', 'Plant growth', { datasets: 2, rows: 4 });
  t.datasets.forEach((d, i) => {
    d.title = ['Control', 'Treated'][i];
    d.values = [[1 + i], [2 + i], [3 + i], [4.5 + i]];
  });
  p.tables.push(t);
  p.analyses.push({ id: 'a1', name: 'Unpaired t test', type: 'ttest', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} });
  return { p, t };
}

const item = (patch: Partial<LayoutItem>): LayoutItem => ({ id: 'i1', kind: 'table', x: 0, y: 0, w: 90, h: 50, ...patch });

describe('tables on layouts', () => {
  it('lists every results tab and every data table', () => {
    const { p, t } = project();
    const src = tableSources(p);
    expect(src.some((s) => s.patch.analysisId === 'a1')).toBe(true);
    expect(src.find((s) => s.patch.tableId === t.id)?.label).toBe('Data: Plant growth');
    expect(tableSourceKey(item(src[0].patch))).toBe(src[0].key);
  });

  it('turns a data table into rows with its column titles', () => {
    const { p, t } = project();
    const d = layoutTableData(p, item({ tableId: t.id }))!;
    expect(d.columns).toEqual(['#', 'Control', 'Treated']);
    expect(d.rows[3].cells).toEqual(['4', '4.5', '5.5']);
  });

  it('shows the live results of an analysis and follows the data', () => {
    const { p, t } = project();
    const before = JSON.stringify(layoutTableData(p, item({ analysisId: 'a1', tab: 0 })));
    expect(before).toContain('P value');
    const rows = layoutTableData(p, item({ analysisId: 'a1', tab: 0 }))!.rows;
    expect(rows.find((r) => r.cells[0] === 'P value')?.cells[1]).toMatch(/\d/);
    // Edits replace the table object, as the store does (results are cached per table object).
    const edited = { ...t, datasets: t.datasets.map((d, i) => (i === 1 ? { ...d, values: [[10], [20], [30], [40]] } : d)) };
    const p2 = { ...p, tables: p.tables.map((x) => (x === t ? edited : x)) };
    expect(JSON.stringify(layoutTableData(p2, item({ analysisId: 'a1', tab: 0 })))).not.toBe(before);
  });

  it('is null once its source is deleted', () => {
    const { p } = project();
    expect(layoutTableData(p, item({ analysisId: 'gone' }))).toBeNull();
    expect(layoutTableData(p, item({ tableId: 'gone' }))).toBeNull();
  });

  it('counts the rows that do not fit the box', () => {
    const many = { title: 'T', columns: ['', 'V'], rows: Array.from({ length: 40 }, (_, k) => ({ cells: [`r${k}`, String(k)] })) };
    const svg = renderToStaticMarkup(createElement('svg', null, layoutTableSvg('x', many, 0, 0, 200, 100, 7)));
    expect(svg).toMatch(/and \d+ more rows/);
    const few = renderToStaticMarkup(createElement('svg', null, layoutTableSvg('x', { ...many, rows: many.rows.slice(0, 3) }, 0, 0, 200, 100, 7)));
    expect(few).not.toMatch(/more row/);
  });
});

describe('placing a new item', () => {
  it('uses free room, else grows the page under what is there', async () => {
    const { spotOrGrow } = await import('../src/model/layoutItems');
    const base = { id: 'l', name: 'F', widthMm: 175, heightMm: 75, rows: 1, cols: 1, panels: [], letters: 'upper' as const, gapMm: 4, mode: 'free' as const };
    expect(spotOrGrow({ ...base, items: [] }, 90, 55)).toEqual({ x: 0, y: 0 });
    const full = { ...base, items: [{ id: 'g', kind: 'graph' as const, x: 0, y: 0, w: 175, h: 70 }] };
    expect(spotOrGrow(full, 90, 55)).toEqual({ x: 0, y: 74, heightMm: 129 });
  });
});
