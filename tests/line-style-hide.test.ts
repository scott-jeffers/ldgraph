import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newGraph, newTable } from '../src/model/factory';
import { dashArray, excludedGhosts, GraphSVG, withoutHiddenPoints } from '../src/graph/GraphSVG';
import { curveTable } from '../src/analysis/sendToTable';

function xy() {
  const t = newTable('xy', 'Decay', { datasets: 1, rows: 4, replicates: 2 });
  t.x = [1, 2, 3, 4];
  t.datasets[0].values = [[10, 12], [6, 8], [3, 5], [2, 2]];
  return t;
}

describe('line weight and pattern', () => {
  it('scales dash patterns with the line width', () => {
    expect(dashArray('solid', 2)).toBeUndefined();
    expect(dashArray(undefined, 2)).toBeUndefined();
    const thin = dashArray('dash', 1)!.split(/[ ,]+/).map(Number);
    const thick = dashArray('dash', 2)!.split(/[ ,]+/).map(Number);
    expect(thick[0]).toBeCloseTo(thin[0] * 2, 5);
  });

  it('draws the chosen width and pattern on the data line', () => {
    const t = xy();
    const g = newGraph(t);
    g.options = { ...g.options, style: 'points-line', lineWidth: 3, lineDash: 'dot' };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toMatch(/stroke-dasharray="[0-9.]+[ ,]/);
    expect(svg).toContain('stroke-linecap="round"');
  });
});

describe('hide versus exclude', () => {
  it('hides one point on the graph only', () => {
    const t = xy();
    const ds = t.datasets[0].id;
    const one = withoutHiddenPoints(t, [`${ds}:1:0`]);
    expect(one.datasets[0].values[1]).toEqual([null, 8]);
    const row = withoutHiddenPoints(t, [`${ds}:2`]);
    expect(row.datasets[0].values[2]).toEqual([null, null]);
    // The table itself is untouched.
    expect(t.datasets[0].values[1]).toEqual([6, 8]);
  });

  it('draws excluded values faded, unless turned off', () => {
    const t = xy();
    t.datasets[0].excluded = [[false, false], [true, false]];
    const g = newGraph(t);
    expect(excludedGhosts(t, g.options)).toHaveLength(1);
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg.match(/data-el="excluded"/g)?.length).toBe(1);
    expect(excludedGhosts(t, { ...g.options, showExcluded: false })).toHaveLength(0);
    expect(excludedGhosts(t, { ...g.options, hiddenPoints: [`${t.datasets[0].id}:1:0`] })).toHaveLength(0);
  });
});

describe('send a curve to a table', () => {
  const curve = { datasetIndex: 0, f: (x: number) => 12 - 2.5 * x };

  it('puts the curve and residuals at the data X values', () => {
    const t = xy();
    const made = curveTable(t, [curve], 'Fit')!;
    expect(made.kind).toBe('xy');
    expect(made.x).toEqual([1, 2, 3, 4]);
    expect(made.datasets.map((d) => d.title)).toEqual(['Fit: Data set A', 'Residuals: Data set A']);
    expect(made.datasets[0].values.map((v) => v[0])).toEqual([9.5, 7, 4.5, 2]);
    // Residual = mean of the replicates minus the curve.
    expect(made.datasets[1].values.map((v) => v[0])).toEqual([1.5, 0, -0.5, 0]);
  });

  it('spreads a smooth curve over the data range, log-spaced for log-X fits', () => {
    const t = xy();
    const lin = curveTable(t, [curve], 'S', { points: 5 })!;
    expect(lin.x).toEqual([1, 1.75, 2.5, 3.25, 4]);
    expect(lin.datasets).toHaveLength(1);
    const log = curveTable(t, [{ ...curve, logX: true }], 'L', { points: 3 })!;
    expect(log.x[1]).toBeCloseTo(2, 6);
  });

  it('leaves excluded values out of the residuals', () => {
    const t = xy();
    t.datasets[0].excluded = [[true, false]];
    const made = curveTable(t, [curve], 'Fit')!;
    expect(made.datasets[1].values[0][0]).toBe(2.5);
  });
});
