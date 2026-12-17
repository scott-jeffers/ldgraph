import { describe, expect, it } from 'vitest';
import { drill, formatSpot, parentSel, sameSel, selGroup, selName, selSelector } from '../src/graph/selection';
import { choicePatch, choicesFor, currentChoice } from '../src/graph/graphTypes';
import { defaultGraphOptions, newTable } from '../src/model/factory';
import { typeIcon } from '../src/graph/typeIcons';

const col = newTable('column', 'T', { datasets: 2, rows: 3 });
col.datasets[0].title = 'Control';
const xy = newTable('xy', 'X', { datasets: 2, rows: 3 });

describe('selecting graph parts', () => {
  it('a point selects its data set first, then the point', () => {
    const pt = { el: 'point', i: 1, v: 5 };
    const first = drill(null, pt);
    expect(first).toEqual({ el: 'series', i: 1 });
    expect(drill(first, pt)).toEqual(pt);
    // A point of another data set starts again at that data set.
    expect(drill({ el: 'series', i: 0 }, pt)).toEqual({ el: 'series', i: 1 });
    // From one point, another point of the same set is selected directly.
    expect(drill({ el: 'point', i: 1, v: 9 }, pt)).toEqual(pt);
  });

  it('a legend entry selects the legend first, then the entry', () => {
    const it1 = { el: 'legend-item', i: 0 };
    expect(drill(null, it1)).toEqual({ el: 'legend' });
    expect(drill({ el: 'legend' }, it1)).toEqual(it1);
  });

  it('Esc goes one level up', () => {
    expect(parentSel({ el: 'point', i: 2, v: 1 })).toEqual({ el: 'series', i: 2 });
    expect(parentSel({ el: 'legend-item', i: 0 })).toEqual({ el: 'legend' });
    expect(parentSel({ el: 'title' })).toBeNull();
  });

  it('compares selections by every field', () => {
    expect(sameSel({ el: 'series', i: 0 }, { el: 'series', i: 0 })).toBe(true);
    expect(sameSel({ el: 'series', i: 0 }, { el: 'series', i: 1 })).toBe(false);
    expect(sameSel({ el: 'axis-x' }, { el: 'axis-x', label: true })).toBe(false);
    expect(sameSel(null, null)).toBe(true);
  });

  it('finds the drawn elements again', () => {
    expect(selSelector({ el: 'series', i: 1 })).toBe('[data-el="series"][data-i="1"]');
    expect(selSelector({ el: 'point', i: 0, v: 2.5, x: 10 })).toBe('[data-el="point"][data-i="0"][data-v="2.5"][data-x="10"]');
    expect(selSelector({ el: 'axis-x', label: true })).toBe('text[data-el="axis-x"]');
    expect(selSelector({ el: 'note', id: 'n"1' })).toContain('[data-id="n\\"1"]');
  });

  it('names the selection and its group for the Format panel', () => {
    expect(selName({ el: 'series', i: 0 }, col)).toBe('Control');
    expect(selName({ el: 'point', i: 0 }, col)).toBe('Control point');
    expect(selName({ el: 'series', i: 1 }, col)).toBe(col.datasets[1].title || 'Data set B');
    expect(selName({ el: 'axis-x', label: true }, col)).toBe('X axis title');
    expect(selGroup({ el: 'point', i: 0 })).toBe('Data sets');
    expect(selGroup({ el: 'title' })).toBeNull();
  });

  it('opens the Format panel section that edits the part', () => {
    expect(formatSpot({ el: 'series', i: 1 }, col)).toEqual({ section: 'datasets', field: 'ds-1' });
    expect(formatSpot({ el: 'title' }, col)).toEqual({ section: 'titles', field: 'graph-title' });
    expect(formatSpot({ el: 'axis-x' }, col)).toEqual({ section: 'titles', field: 'x-title' });
    expect(formatSpot({ el: 'axis-x' }, xy)).toEqual({ section: 'axes', field: 'x-min' });
    expect(formatSpot({ el: 'axis-x', label: true }, xy)).toEqual({ section: 'titles', field: 'x-title' });
    expect(formatSpot({ el: 'bracket', a: 0, b: 1 }, col)).toEqual({ section: 'significance' });
  });
});

describe('graph types', () => {
  it('offers one list per table kind', () => {
    expect(choicesFor(col).map((c) => c.id)).toEqual(['dots', 'bars', 'hbars', 'forest', 'bars-points', 'box', 'violin', 'before-after', 'histogram']);
    expect(choicesFor(xy).map((c) => c.id)).toEqual(['connected', 'points', 'area']);
    const multi = newTable('multi', 'M', { datasets: 3, rows: 3 });
    const grouped = newTable('grouped', 'G', { datasets: 2, rows: 3, replicates: 2 });
    expect(choicesFor(multi).map((c) => c.id)).toContain('volcano');
    expect(choicesFor(multi).map((c) => c.id)).toContain('bubble');
    expect(choicesFor(col).map((c) => c.id)).not.toContain('volcano');
    expect(choicesFor(grouped).map((c) => c.id)).toContain('heatmap');
    for (const c of [...choicesFor(col), ...choicesFor(xy), ...choicesFor(multi), ...choicesFor(grouped)]) expect(typeIcon(c.icon)).toBeTruthy();
  });

  it('recognises the type a graph shows', () => {
    const o = defaultGraphOptions(col);
    expect(currentChoice(col, { ...o, style: 'bar', showPoints: true })?.id).toBe('bars-points');
    expect(currentChoice(col, { ...o, style: 'bar', showPoints: false })?.id).toBe('bars');
    expect(currentChoice(col, { ...o, style: 'box', showPoints: true })?.id).toBe('box');
    expect(currentChoice(col, { ...o, style: 'forest', errorBar: 'sd', showPoints: false })?.id).toBe('forest');
  });

  it('switching keeps the chosen error bars, except where the type needs its own', () => {
    const [bars] = choicesFor(col).filter((c) => c.id === 'bars');
    const forest = choicesFor(col).find((c) => c.id === 'forest')!;
    const hist = choicesFor(col).find((c) => c.id === 'histogram')!;
    expect(choicePatch(bars)).toEqual({ style: 'bar', showPoints: false });
    expect(choicePatch(forest).errorBar).toBe('ci95');
    expect(choicePatch(hist).yFromZero).toBe(true);
  });

  it('survival graphs switch the number at risk on and off', () => {
    const s = newTable('survival', 'S', { datasets: 1, rows: 3 });
    const o = defaultGraphOptions(s);
    expect(currentChoice(s, { ...o, atRisk: true })?.id).toBe('km-risk');
    expect(currentChoice(s, { ...o, atRisk: false })?.id).toBe('km');
  });
});

describe('visual cues match what a part can do', () => {
  it('only the graph and plot area resize', async () => {
    const { partCaps } = await import('../src/graph/selection');
    for (const el of ['graph', 'plot']) expect(partCaps({ el }).resize).toBe(true);
    for (const el of ['title', 'legend', 'y-title', 'axis-x', 'axis-y', 'series', 'point', 'note', 'bracket', 'legend-item', 'equation'])
      expect(partCaps({ el }).resize).toBe(false);
  });

  it('labels that drag are the only ones that say so', async () => {
    const { partCaps } = await import('../src/graph/selection');
    for (const s of [{ el: 'title' }, { el: 'legend' }, { el: 'legend-item', i: 0 }, { el: 'y-title' }, { el: 'axis-x', label: true }, { el: 'bracket', a: 0, b: 1 }, { el: 'note', id: 'n' }, { el: 'y2-title' }, { el: 'equation' }, { el: 'at-risk' }, { el: 'row-labels' }, { el: 'values' }])
      expect(partCaps(s).move).toBe(true);
    for (const s of [{ el: 'axis-x' }, { el: 'axis-y' }, { el: 'axis-y2' }, { el: 'series', i: 0 }, { el: 'point', i: 0, v: 1 }, { el: 'curve', i: 0 }, { el: 'graph' }, { el: 'plot' }, { el: 'ref-line' }, { el: 'slice', row: 0 }, { el: 'axis-x', tick: 'ds' as const, i: 0 }])
      expect(partCaps(s).move).toBe(false);
  });

  it('double-click types in titles, notes, legend entries and category names', async () => {
    const { partCaps } = await import('../src/graph/selection');
    for (const s of [{ el: 'title' }, { el: 'y-title' }, { el: 'axis-x', label: true }, { el: 'note', id: 'n' }, { el: 'legend-item', i: 1 }, { el: 'axis-x', tick: 'ds' as const, i: 0 }, { el: 'axis-x', tick: 'row' as const, row: 2 }])
      expect(partCaps(s).edit).toBe(true);
    for (const s of [{ el: 'axis-x' }, { el: 'axis-y' }, { el: 'series', i: 0 }, { el: 'legend' }, { el: 'bracket' }])
      expect(partCaps(s).edit).toBe(false);
  });

  it('a category label is found, named and edited through its data set', async () => {
    const { selSelector, formatSpot, selName, sameSel } = await import('../src/graph/selection');
    const ds = { el: 'axis-x', tick: 'ds' as const, i: 0 };
    expect(selSelector(ds)).toBe('[data-tick="ds"][data-i="0"]');
    expect(selSelector({ el: 'axis-x', tick: 'row', row: 3 })).toBe('[data-tick="row"][data-row="3"]');
    expect(formatSpot(ds, col)).toEqual({ section: 'datasets', field: 'ds-0' });
    expect(selName(ds, col)).toBe('Control');
    expect(sameSel(ds, { el: 'axis-x' })).toBe(false);
    expect(sameSel({ el: 'axis-x', tick: 'row', row: 1 }, { el: 'axis-x', tick: 'row', row: 2 })).toBe(false);
  });
});

describe('every part of a forest plot is its own part', () => {
  it('row labels, each row and the values column are picked apart and move along their rows', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { GraphSVG } = await import('../src/graph/GraphSVG');
    const { snapMove } = await import('../src/graph/moved');
    const table = newTable('column', 'F', { datasets: 2, rows: 3 });
    table.datasets.forEach((d, k) => (d.values = [[1 + k], [2 + k], [4 + k]]));
    const graph = { id: 'g', name: 'G', tableId: table.id, options: { ...defaultGraphOptions(table), style: 'forest' as const, errorBar: 'ci95' as const } } as never;
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table, graph }));
    expect(svg).toContain('data-el="row-labels"');
    expect(svg).toContain('data-el="values"');
    // A row's group holds only its mark and interval, not its label or its numbers.
    const row = svg.match(/<g data-el="series"[^>]*>([\s\S]*?)<\/g>/)![1];
    expect(row).not.toContain('<text');
    // Labels and values slide sideways only; the number at risk only up and down.
    expect(snapMove('rowLabels', 0.1, 0.2, false)).toEqual([0.1, 0]);
    expect(snapMove('values', -0.1, 0.2, false)).toEqual([-0.1, 0]);
    expect(snapMove('atRisk', 0.1, 0.2, false)).toEqual([0, 0.2]);
    const hidden = renderToStaticMarkup(createElement(GraphSVG, { table, graph: { ...(graph as { options: object }), options: { ...(graph as { options: object }).options, forestValues: false } } as never }));
    expect(hidden).not.toContain('data-el="values"');
  });
});
