import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DataTable, Graph } from '../src/model/types';
import { newGraph, newTable } from '../src/model/factory';
import { contourGrid, isoBands, pickedVars, project3d, rowGroups, ternaryPoints, ternaryXY } from '../src/graph/multiGraphs';
import { fold, guessMap, mapPlaces } from '../src/graph/mapGeo';
import { GraphSVG } from '../src/graph/GraphSVG';
import { setMapGeo } from '../src/graph/mapDraw';
import * as mapGeo from '../src/graph/mapGeo';

function table(cols: (number | null)[][], titles?: string[]): DataTable {
  const t = newTable('multi', 'T', { datasets: cols.length, rows: cols[0].length });
  cols.forEach((col, c) => {
    t.datasets[c].values = col.map((v) => [v]);
    if (titles) t.datasets[c].title = titles[c];
  });
  return t;
}

describe('many-variable graph helpers', () => {
  it('scales ternary parts to shares and places the corners', () => {
    const t = table([[2, 0, -1], [1, 0, 1], [1, 5, 1]]);
    const pts = ternaryPoints(t, 0, 1, 2);
    expect(pts).toHaveLength(2); // the row with a negative part is left out
    expect(pts[0].p).toEqual([0.5, 0.25, 0.25]);
    expect(pts[1].p).toEqual([0, 0, 1]);
    const s = 100;
    expect(ternaryXY([1, 0, 0], s)[0]).toBeCloseTo(50);
    expect(ternaryXY([1, 0, 0], s)[1]).toBeCloseTo((s * Math.sqrt(3)) / 2);
    expect(ternaryXY([0, 1, 0], s)).toEqual([0, 0]);
    expect(ternaryXY([0, 0, 1], s)).toEqual([100, 0]);
  });

  it('turns 3D points without changing their length', () => {
    const p = project3d(1, 0, 0, 0, 0);
    expect(p.sx).toBeCloseTo(1);
    expect(p.sy).toBeCloseTo(0);
    const q = project3d(0.3, -0.4, 0.5, 35, 20);
    expect(Math.hypot(q.sx, q.sy, q.depth)).toBeCloseTo(Math.hypot(0.3, 0.4, 0.5));
    // Seen from the side (pitch 0), Z is straight up.
    expect(project3d(0, 0, 1, 70, 0).sy).toBeCloseTo(1);
  });

  it('uses a full grid as it is and interpolates scattered points', () => {
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (const y of [0, 1, 2]) for (const x of [0, 1, 2, 3]) (xs.push(x), ys.push(y), zs.push(x + 10 * y));
    const g = contourGrid(table([xs, ys, zs]), 0, 1, 2)!;
    expect(g.gridded).toBe(true);
    expect(g.z[2][3]).toBe(23);
    const s = contourGrid(table([[0, 1, 0, 1, 0.5], [0, 0, 1, 1, 0.5], [0, 1, 1, 2, 9]]), 0, 1, 2, 11)!;
    expect(s.gridded).toBe(false);
    expect(s.z[0][0]).toBe(0); // a grid node on a data point takes its value
    expect(s.z[5][5]).toBe(9);
    // Shepard weights 1/d^2 stay within the data's range.
    expect(Math.min(...s.z.flat())).toBeGreaterThanOrEqual(0);
    expect(Math.max(...s.z.flat())).toBeLessThanOrEqual(9);
  });

  it('closes contour bands into rings', () => {
    const z = [
      [0, 0, 0, 0],
      [0, 5, 5, 0],
      [0, 5, 5, 0],
      [0, 0, 0, 0],
    ];
    const rings = isoBands(z, 2.5);
    expect(rings).toHaveLength(1);
    const r = rings[0];
    expect(r[0]).toEqual(r[r.length - 1]);
    const xs = r.map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(0.5);
    expect(Math.max(...xs)).toBeCloseTo(2.5);
    expect(isoBands(z, 10)).toHaveLength(0);
  });

  it('picks number variables and groups rows by a category column', () => {
    const t = table([[1, 2, 3], [4, 5, 6], [1, 2, 1]], ['a', 'b', 'g']);
    t.datasets[2].levels = ['North', 'South'];
    expect(pickedVars(t, undefined)).toEqual([0, 1]);
    expect(pickedVars(t, { vars: [1] })).toEqual([1]);
    const g = rowGroups(t, { group: 2 })!;
    expect(g.levels).toEqual(['North', 'South']);
    expect([0, 1, 2].map(g.of)).toEqual([0, 1, 0]);
    expect(rowGroups(t, { group: null })).toBeNull();
  });
});

describe('maps', () => {
  it('knows states by name or code and countries by common names', () => {
    expect(fold('Côte d’Ivoire')).toBe('cote d ivoire');
    expect(guessMap(['Ohio', 'TX', 'new york'])).toBe('us');
    expect(guessMap(['France', 'Brazil', 'Ohio'])).toBe('world');
    const us = mapPlaces('us', [[0, 0], [600, 400]]);
    expect(us.length).toBeGreaterThanOrEqual(51);
    expect(us.find((p) => p.name === 'Texas')!.keys).toContain('tx');
    expect(us.every((p) => p.d.startsWith('M'))).toBe(true);
    const world = mapPlaces('world', [[0, 0], [600, 300]]);
    expect(world.find((p) => p.name === 'United States of America')!.keys).toContain('usa');
    expect(world.some((p) => p.name === 'Antarctica')).toBe(false);
  });

  it('shades each place by its mean and lists names it cannot place', () => {
    setMapGeo(mapGeo);
    const t = table([[1, 2, 1, 3], [10, 20, 30, 5]], ['State', 'Score']);
    t.datasets[0].levels = ['Ohio', 'TX', 'Atlantis'];
    const g: Graph = newGraph(t);
    g.options.style = 'map';
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg).toContain('Ohio: 20'); // mean of 10 and 30
    expect(svg).toContain('Texas: 20');
    expect(svg).toContain('Not on this map: Atlantis');
  });
});

describe('bubble plots over time', () => {
  it('shows one time at a time and keeps the axes of every time', async () => {
    const { timeValues, bubbleTime } = await import('../src/graph/moreGraphs');
    const t = table([[1, 2, 3, 4], [1, 2, 3, 4], [5, 5, 5, 5], [2001, 2001, 2002, 2002]], ['x', 'y', 'size', 'year']);
    expect(timeValues(t, 3)).toEqual([2001, 2002]);
    expect(bubbleTime(t, { time: 3 })).toEqual({ times: [2001, 2002], at: 2001 });
    expect(bubbleTime(t, { time: 3, at: 2002 })!.at).toBe(2002);
    expect(bubbleTime(t, { time: 3, at: 1999 })!.at).toBe(2001);
    expect(bubbleTime(t, { time: null })).toBeNull();
    const g: Graph = newGraph(t);
    g.options.style = 'bubble';
    g.options.bubble = { x: 0, y: 1, size: 2, time: 3, at: 2002 };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    expect(svg.match(/<circle[^>]*data-el="point"/g)).toHaveLength(2);
    expect(svg).toContain('Row 3:');
    expect(svg).not.toContain('Row 1:');
    expect(svg).toMatch(/data-el="time"[^>]*>2002</);
  });
});
