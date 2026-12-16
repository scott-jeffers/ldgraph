import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { deleteRows, insertRows, sortRows } from '../src/model/edit';
import { newGraph, newTable } from '../src/model/factory';
import { tableRows } from '../src/io/tableCSV';
import { GraphSVG } from '../src/graph/GraphSVG';
import { useStore } from '../src/model/store';

function xy() {
  const t = newTable('xy', 'Calibration', { datasets: 1, rows: 3 });
  t.x = [3, 1, 2];
  t.xErr = [0.3, 0.1, null];
  t.datasets[0].values = [[30], [10], [20]];
  return t;
}

describe('X error column', () => {
  it('moves with its row when rows are sorted, inserted or deleted', () => {
    const s = sortRows(xy(), { col: -1, rep: 0 }, 1);
    expect(s.x.slice(0, 3)).toEqual([1, 2, 3]);
    expect(s.xErr!.slice(0, 3)).toEqual([0.1, null, 0.3]);
    const byErr = sortRows(xy(), { col: -3, rep: 0 }, -1);
    expect(byErr.x.slice(0, 3)).toEqual([3, 1, 2]);
    expect(insertRows(xy(), 1).xErr).toEqual([0.3, null, 0.1, null]);
    expect(deleteRows(xy(), [0]).xErr).toEqual([0.1, null]);
  });

  it('is written to by the grid like any cell', () => {
    const t = xy();
    useStore.setState({ project: { ...useStore.getState().project, tables: [t] } });
    useStore.getState().setCell(t.id, -3, 2, 0, 0.25);
    expect(useStore.getState().project.tables[0].xErr).toEqual([0.3, 0.1, 0.25]);
  });

  it('exports as its own column', () => {
    const rows = tableRows(xy());
    expect(rows[0].slice(0, 2)).toEqual(['X', 'X error']);
    expect(rows[1].slice(0, 2)).toEqual(['3', '0.3']);
  });

  it('draws horizontal error bars, which the graph can hide', () => {
    const t = xy();
    const g = newGraph(t);
    const on = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(on.match(/data-el="x-error"/g)?.length).toBe(2);
    const off = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: { ...g, options: { ...g.options, xErrorBars: false } } }));
    expect(off).not.toContain('x-error');
  });
});
