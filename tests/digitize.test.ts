import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GraphSVG } from '../src/graph/GraphSVG';
import { graphOutputs, graphSource } from '../src/graph/outputs';
import { defaultGraphOptions, emptyProject, newTable } from '../src/model/factory';
import type { DataTable, Graph, GraphOptions } from '../src/model/types';
import { axisProblem, pixelStep, readPoints, roundToPixel, toPixel, toValue, type AxisCal, type Clicked } from '../src/digitize/calibrate';
import { digitizedTable } from '../src/digitize/make';

describe('axis calibration', () => {
  const lin: AxisCal = { p1: 100, p2: 500, v1: 0, v2: 40, log: false };
  const log: AxisCal = { p1: 400, p2: 100, v1: 1, v2: 1000, log: true };
  it('maps pixels to values and back', () => {
    expect(toValue(300, lin)).toBe(20);
    expect(toValue(0, lin)).toBe(-10);
    expect(toValue(300, log)).toBeCloseTo(10, 10);
    expect(toValue(200, log)).toBeCloseTo(100, 10);
    for (const v of [0.5, 3, 77]) expect(toValue(toPixel(v, log), log)).toBeCloseTo(v, 10);
  });
  it('rounds to what one pixel can tell apart', () => {
    expect(pixelStep(300, lin)).toBeCloseTo(0.1, 10);
    expect(roundToPixel(12.3456789, 0.1)).toBe(12.35);
    expect(roundToPixel(1234.5678, 3)).toBe(1234.6);
  });
  it('says what is missing', () => {
    expect(axisProblem({ p1: 1 })).toMatch(/two points/);
    expect(axisProblem({ p1: 1, p2: 200, v1: 3, v2: 3 })).toMatch(/different/);
    expect(axisProblem({ p1: 1, p2: 200, v1: 0, v2: 10, log: true })).toMatch(/above zero/);
    expect(axisProblem(lin)).toBeNull();
  });
  it('makes XY and Column tables from read points', () => {
    const pts = [
      { set: 1, x: 2, y: 5 },
      { set: 0, x: 3, y: 1 },
      { set: 0, x: 1, y: 2 },
    ];
    const xy = digitizedTable('T', ['A', 'B'], pts, 'xy');
    expect(xy.x).toEqual([1, 3, 2]);
    expect(xy.datasets[0].values.map((r) => r[0])).toEqual([2, 1, null]);
    expect(xy.datasets[1].values.map((r) => r[0])).toEqual([null, null, 5]);
    const col = digitizedTable('T', ['A', 'B'], pts, 'column');
    expect(col.datasets[0].values.map((r) => r[0])).toEqual([1, 2]);
  });
});

// ---- Accuracy test set: graphs drawn by LDGraph itself, read back as a person would. ----
//
// Each graph is rendered to SVG, then "rasterised" at a given width: every position is
// rounded to a whole pixel, as a click on a picture is. Calibration uses the first and last
// labelled tick of each axis; points are clicked at their marker centres, optionally off by
// up to `slop` pixels. The read values must land within a stated share of the axis range.

/** A seeded random number generator (mulberry32), so the set is the same every run. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function render(t: DataTable, opts: Partial<GraphOptions>): string {
  const g: Graph = { id: 'g', name: 'g', tableId: t.id, options: { ...defaultGraphOptions(t), ...opts } };
  const p = { ...emptyProject(), tables: [t], graphs: [g] };
  const src = graphSource(p, g, t);
  return renderToStaticMarkup(createElement(GraphSVG, { table: src, graph: g, ...graphOutputs(p, g, src) }));
}

interface Tick {
  pos: number;
  value: number;
}
/** Labelled ticks of one axis, from the drawn SVG. */
function ticks(svg: string, axis: 'x' | 'y'): Tick[] {
  const block = svg.split(`data-el="axis-${axis}"`)[1].split('</g></g>')[0];
  const out: Tick[] = [];
  for (const m of block.matchAll(/translate\(([-\d.]+),([-\d.]+)\)"><line[^>]*><\/line><text[^>]*>([^<]+)<\/text>/g)) {
    const value = Number(m[3].replace(/,/g, '').replace(/−/g, '-'));
    if (Number.isFinite(value)) out.push({ pos: Number(axis === 'x' ? m[1] : m[2]), value });
  }
  return out;
}
function points(svg: string): { x: number; y: number; set: number }[] {
  return [...svg.matchAll(/transform="translate\(([-\d.]+),([-\d.]+)\)"[^>]*data-el="point" data-i="(\d+)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), set: Number(m[3]) }));
}

interface Case {
  name: string;
  table: DataTable;
  opts: Partial<GraphOptions>;
  truth: { x: number; y: number; set: number }[];
  yLog?: boolean;
}

function cases(): Case[] {
  const r = rng(20261217);
  const out: Case[] = [];
  // Linear XY graphs, one to three series, values on assorted scales.
  for (let k = 0; k < 8; k++) {
    const sets = 1 + (k % 3);
    const rows = 6 + Math.floor(r() * 10);
    const scale = [1, 0.01, 250, 7.5][k % 4];
    const t = newTable('xy', `Linear ${k}`, { datasets: sets, rows });
    const truth: Case['truth'] = [];
    for (let i = 0; i < rows; i++) {
      t.x[i] = +(i * 1.5 + r()).toFixed(3);
      for (let s = 0; s < sets; s++) {
        const y = +((10 + 5 * s + i * 2 + r() * 6) * scale).toPrecision(4);
        t.datasets[s].values[i][0] = y;
        truth.push({ x: t.x[i] as number, y, set: s });
      }
    }
    out.push({ name: `linear XY ${k} (${sets} series)`, table: t, opts: { style: 'points' }, truth });
  }
  // Log Y: values over three decades.
  for (let k = 0; k < 4; k++) {
    const rows = 8;
    const t = newTable('xy', `Log ${k}`, { datasets: 1, rows });
    const truth: Case['truth'] = [];
    for (let i = 0; i < rows; i++) {
      t.x[i] = i;
      const y = +(10 ** (0.2 + i * 0.4 + r() * 0.2)).toPrecision(4);
      t.datasets[0].values[i][0] = y;
      truth.push({ x: i, y, set: 0 });
    }
    out.push({ name: `log Y ${k}`, table: t, opts: { style: 'points', yLog: true }, truth, yLog: true });
  }
  return out;
}

function readBack(c: Case, widthPx: number, slop: number, seed: number) {
  const svg = render(c.table, c.opts);
  const vbW = Number(/viewBox="0 0 ([\d.]+)/.exec(svg)![1]);
  const s = widthPx / vbW;
  const px = (v: number) => Math.round(v * s);
  const r = rng(seed);
  const jit = () => Math.round((r() * 2 - 1) * slop);
  const xt = ticks(svg, 'x');
  const yt = ticks(svg, 'y');
  const xa: AxisCal = { p1: px(xt[0].pos), p2: px(xt[xt.length - 1].pos), v1: xt[0].value, v2: xt[xt.length - 1].value, log: false };
  const ya: AxisCal = { p1: px(yt[0].pos), p2: px(yt[yt.length - 1].pos), v1: yt[0].value, v2: yt[yt.length - 1].value, log: !!c.yLog };
  const clicked: Clicked[] = points(svg).map((p) => ({ x: px(p.x) + jit(), y: px(p.y) + jit(), set: p.set }));
  const read = readPoints(clicked, xa, ya);
  expect(read.length).toBe(c.truth.length);
  // Worst error as a share of each axis range (log axes: of the range in decades).
  const span = (a: AxisCal, lo: number, hi: number) => (a.log ? Math.log10(hi) - Math.log10(lo) : hi - lo);
  const xs = c.truth.map((t) => t.x);
  const ys = c.truth.map((t) => t.y);
  const xr = span(xa, Math.min(...xs), Math.max(...xs)) || 1;
  const yr = span(ya, Math.min(...ys), Math.max(...ys)) || 1;
  let worst = 0;
  // Points are drawn series by series, in row order: match them up the same way.
  const want = [...c.truth].sort((a, b) => a.set - b.set);
  read.forEach((got, i) => {
    const w = want[i];
    const ex = Math.abs(got.x - w.x) / xr;
    const ey = ya.log ? Math.abs(Math.log10(got.y) - Math.log10(w.y)) / yr : Math.abs(got.y - w.y) / yr;
    worst = Math.max(worst, ex, ey);
  });
  return worst;
}

describe('accuracy on graphs drawn by LDGraph', () => {
  const set = cases();
  it('has a varied test set', () => {
    expect(set.length).toBeGreaterThanOrEqual(12);
  });
  for (const c of set) {
    it(`${c.name}: exact clicks on a 1000-pixel picture read within 0.5% of the range`, () => {
      const w = readBack(c, 1000, 0, 1);
      if (process.env.DG_REPORT) console.log(c.name, w);
      expect(w).toBeLessThan(0.005);
    });
    it(`${c.name}: clicks off by up to 2 pixels on a 1000-pixel picture read within 1.5% of the range`, () => {
      expect(readBack(c, 1000, 2, 7)).toBeLessThan(0.015);
    });
    it(`${c.name}: exact clicks on a small 400-pixel screenshot read within 1.5% of the range`, () => {
      expect(readBack(c, 400, 0, 3)).toBeLessThan(0.015);
    });
  }
});
