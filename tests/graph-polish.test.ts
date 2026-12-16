import { describe, expect, it } from 'vitest';
import { newTable, newGraph } from '../src/model/factory';
import { quickTest, suggestModel } from '../src/graph/quickFit';
import { closePairs, colorDistance, ORDERED_PALETTES, PALETTES } from '../src/graph/palette';
import { first, step, tidy, SEP, type MenuEntry } from '../src/menu/model';
import { findPick, resultRange, resultsTable } from '../src/analysis/resultsGraph';
import { runAnalysis } from '../src/analysis/run';
import { sizeMenu } from '../src/menu/graphMenus';
import { stepHow, typeStates } from '../src/graph/graphTypes';
import type { DataTable } from '../src/model/types';
import type { MenuAction } from '../src/menu/model';

function xy(x: number[], ys: number[][]): DataTable {
  const t = newTable('xy', 'T', { datasets: ys.length, replicates: 1, rows: x.length });
  t.x = x;
  t.datasets.forEach((d, i) => (d.values = ys[i].map((v) => [v])));
  return t;
}

describe('suggested curve on the graph menu', () => {
  const x = [0, 1, 2, 4, 8, 16, 24];
  it('suggests a decay for a fall that levels off', () => {
    expect(suggestModel(xy(x, [x.map((v) => 100 * Math.exp(-0.2 * v) + 10)]))).toBe('decay1');
  });
  it('suggests an association for a rise that levels off', () => {
    expect(suggestModel(xy(x, [x.map((v) => 100 * (1 - Math.exp(-0.25 * v)))]))).toBe('assoc1');
  });
  it('suggests growth for a rise that speeds up', () => {
    expect(suggestModel(xy(x, [x.map((v) => Math.exp(0.15 * v))]))).toBe('growth');
  });
  it('suggests a straight line for a steady change', () => {
    expect(suggestModel(xy(x, [x.map((v) => 3 * v + 2)]))).toBe('line');
  });
  it('suggests dose-response for concentrations over decades, and for log doses', () => {
    const doses = [1e-9, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4];
    const resp = [98, 95, 80, 40, 10, 4];
    expect(suggestModel(xy(doses, [resp]))).toBe('inhibitor4');
    expect(suggestModel(xy(doses.map(Math.log10), [[...resp].reverse()]))).toBe('agonist4');
  });
});

describe('quick test for comparison brackets', () => {
  it('runs an unpaired t test for two columns and one-way ANOVA for more', () => {
    expect(quickTest(newTable('column', 'A', { datasets: 2 }))?.type).toBe('ttest');
    expect(quickTest(newTable('column', 'A', { datasets: 4 }))?.type).toBe('anova1');
    expect(quickTest(newTable('column', 'A', { datasets: 1 }))).toBeNull();
    expect(quickTest(newTable('xy', 'A', { datasets: 3 }))).toBeNull();
  });
});

describe('palettes', () => {
  it('keeps neighbouring colors of each categorical palette apart for full color vision', () => {
    for (const [name, p] of Object.entries(PALETTES)) {
      if (ORDERED_PALETTES.includes(name as never) || name === 'mono') continue;
      for (let i = 1; i < p.colors.length; i++) expect(colorDistance(p.colors[i - 1], p.colors[i]), `${name} ${i}`).toBeGreaterThanOrEqual(15);
    }
  });
  it('orders the one-hue palettes from dark to light', () => {
    const lum = (h: string) => [1, 3, 5].reduce((s, k) => s + parseInt(h.slice(k, k + 2), 16), 0);
    for (const name of ORDERED_PALETTES) {
      const c = PALETTES[name].colors;
      for (let i = 1; i < c.length; i++) expect(lum(c[i])).toBeGreaterThan(lum(c[i - 1]));
    }
  });
  it('flags custom colors that are too close to tell apart', () => {
    expect(closePairs(['#3B4BA8', '#3C4CA9', '#D23F74'])).toEqual([[0, 1]]);
    expect(closePairs(['#3B4BA8', null, '#3C4CA9'])).toEqual([[0, 2]]);
    expect(closePairs(['#3B4BA8', '#D23F74'])).toEqual([]);
  });
});

describe('menu headings', () => {
  it('skip headings when moving through a menu and drop headings that head nothing', () => {
    const items = tidy([{ kind: 'heading', label: 'Group' }, { label: 'A', run: () => {} }, SEP, { kind: 'heading', label: 'Empty' }, SEP, { label: 'B', run: () => {} }]) as MenuEntry[];
    expect(items.map((e) => e.kind ?? 'item')).toEqual(['heading', 'item', 'sep', 'item']);
    expect(first(items)).toBe(1);
    expect(step(items, 1, 1)).toBe(3);
    expect(step(items, 3, 1)).toBe(1);
  });
});

describe('Size menu', () => {
  it('makes square, sets journal widths keeping the shape, and resets to the starting size', () => {
    const t = newTable('column', 'A', { datasets: 2, rows: 3 });
    const g = newGraph(t);
    g.options.widthMm = 100;
    g.options.heightMm = 50;
    const calls: unknown[] = [];
    const menu = sizeMenu(g, t, (w, h) => calls.push([w, h]), () => calls.push('square'));
    const items = tidy(menu.items) as MenuAction[];
    items.find((i) => i.label === 'Make square')!.run();
    items.find((i) => i.label?.startsWith('1 column'))!.run();
    items.find((i) => i.label === 'Reset to the starting size')!.run();
    expect(calls).toEqual(['square', [85, 43], [70, 65]]);
  });
});

describe('graph types that regroup the data', () => {
  it('say how in a few words', () => {
    const t = xy([1, 2, 3], [[1, 2, 3]]);
    const bars = typeStates(t).find((s) => s.id === 'bars');
    expect(bars?.state).toBe('step');
    expect(bars?.how).toBe('X values become groups');
    expect(stepHow('column', 'xy')).toBe('Columns become X positions');
  });
});

describe('graphs of results', () => {
  it('reads ranges written in results cells', () => {
    expect(resultRange('9253 to 10731')).toEqual([9253, 10731]);
    expect(resultRange('−1.5 to 2')).toEqual([-1.5, 2]);
    expect(resultRange('n/a')).toBeNull();
  });

  it('draws a best-fit value with its 95% CI for every data set, and follows the data', () => {
    const x = [0, 1, 2, 3, 4, 6, 8, 10, 15, 20, 30];
    const t = xy(x, [x.map((v) => 9000 * Math.exp(-0.1 * v) + 1000 + ((v * 37) % 7) * 20), x.map((v) => 8500 * Math.exp(-0.3 * v) + 1100 + ((v * 13) % 5) * 25)]);
    t.datasets[0].title = 'Control';
    t.datasets[1].title = 'Treated';
    const a = { id: 'an1', name: 'Fit', type: 'nonlin' as const, tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: { model: 'decay1' as const } };
    const out = runAnalysis(a, t);
    const tab = out.tabs[0];
    const pick = { analysisId: 'an1', tab: tab.name, section: 'Best-fit values', row: 'K' };
    const found = findPick(out, pick);
    expect(found?.ci).toBeTruthy();
    const r = resultsTable(out, pick, 'g~results');
    expect(r.kind).toBe('column');
    expect(r.yFormat).toBe('ul');
    expect(r.datasets.map((d) => d.title)).toEqual(['Control', 'Treated']);
    const [k, hi, lo] = r.datasets[0].values[0] as number[];
    expect(lo).toBeLessThan(k);
    expect(hi).toBeGreaterThan(k);
    expect(k).toBeCloseTo(0.1, 1);
    // A different data set moves the graph with it.
    const t2 = { ...t, datasets: t.datasets.map((d, i) => (i === 0 ? { ...d, values: x.map((v) => [9000 * Math.exp(-0.2 * v) + 1000]) } : d)) };
    const k2 = (resultsTable(runAnalysis(a, t2), pick, 'g~results').datasets[0].values[0] as number[])[0];
    expect(k2).toBeCloseTo(0.2, 2);
  });
});
