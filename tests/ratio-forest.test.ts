import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SAMPLES } from '../src/model/samples';
import { newGraph, newTable } from '../src/model/factory';
import { ratioRows } from '../src/graph/ratios';
import { riskMeasures } from '../src/stats/contingency';
import { hazardRatio } from '../src/stats/survival';
import { GraphSVG } from '../src/graph/GraphSVG';
import { currentType, typeStates } from '../src/graph/graphTypes';
import { colorFor } from '../src/graph/palette';

describe('ratio forest plots', () => {
  it('a 2×2 table shows the same odds ratio and relative risk as the contingency results', () => {
    const t = SAMPLES.find((s) => s.kind === 'contingency')!.build();
    const cells = [0, 1].map((r) => t.datasets.map((d) => d.values[r][0] as number));
    const m = riskMeasures(cells);
    const or = ratioRows(t);
    expect(or.kind).toBe('or');
    expect(or.rows).toHaveLength(1);
    expect(or.rows[0].est).toBeCloseTo(m.oddsRatio, 12);
    expect([or.rows[0].lo, or.rows[0].hi]).toEqual(m.orCI);
    const rr = ratioRows(t, 'rr').rows[0];
    expect(rr.est).toBeCloseTo(m.relativeRisk, 12);
    expect(or.reference).toBe(t.rowTitles![1]);
  });

  it('survival groups show the Mantel-Haenszel hazard ratio against the last group', () => {
    const t = SAMPLES.find((s) => s.kind === 'survival')!.build();
    const groups = t.datasets.map((d) => d.values.flatMap((row, r) => (row[0] === 0 || row[0] === 1 ? [{ time: t.x[r] as number, event: row[0] === 1 }] : [])));
    const h = hazardRatio(groups[0], groups[groups.length - 1]);
    const out = ratioRows(t);
    expect(out.kind).toBe('hr');
    expect(out.rows[0].est).toBeCloseTo(h.mantelHaenszel, 12);
    expect(out.rows[0].lo).toBeCloseTo(h.ciLow, 12);
    expect(out.rows[0].hi).toBeCloseTo(h.ciHigh, 12);
  });

  it('every row is compared with the last one, and rows without counts are skipped', () => {
    const t = newTable('contingency', 'Three arms', { datasets: 2, rows: 4 });
    t.rowTitles = ['High', 'Low', 'Empty', 'Placebo'];
    t.datasets[0].values = [[10], [6], [null], [4]];
    t.datasets[1].values = [[20], [24], [null], [26]];
    const out = ratioRows(t);
    expect(out.reference).toBe('Placebo');
    expect(out.rows.map((r) => r.title)).toEqual(['High', 'Low']);
    expect(out.rows[0].est).toBeCloseTo((10 * 26) / (20 * 4), 12);
  });

  it('is offered as a fitting type and draws on a log axis with a line at 1', () => {
    for (const kind of ['contingency', 'survival'] as const) {
      const t = SAMPLES.find((s) => s.kind === kind)!.build();
      const st = typeStates(t).find((s) => s.id === 'forest')!;
      expect(st.state).toBe('fit');
      const g = newGraph(t);
      g.options = { ...g.options, ...st.patch };
      expect(currentType(t, g.options)).toBe('forest');
      const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
      expect(svg).toContain('data-el="ref-line"');
      expect(svg).toMatch(kind === 'survival' ? /Hazard ratio vs/ : /Odds ratio vs/);
      // Switching back gives the survival curve again.
      if (kind === 'survival') expect(currentType(t, { ...g.options, ...typeStates(t).find((s) => s.id === 'km')!.patch })).toBe('km');
    }
  });
});

describe('graphs drawn after a step', () => {
  it('a box per X takes its data set’s color, not one color per box', () => {
    const t = newTable('xy', 'Decay', { datasets: 2, replicates: 3, rows: 4 });
    t.x = [0, 1, 2, 3];
    t.datasets.forEach((d, i) => (d.values = d.values.map((_, r) => [10 - r + i, 11 - r + i, 12 - r + i])));
    const box = typeStates(t).find((s) => s.id === 'box')!;
    const g = newGraph(t);
    g.options = { ...g.options, ...box.patch };
    const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
    const used = new Set([...svg.matchAll(/stroke="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase()).filter((c) => c !== '#000000'));
    const palette = [0, 1, 2, 3, 4, 5].map((i) => colorFor(g.options.palette, i).toUpperCase());
    expect([...used].filter((c) => palette.includes(c)).sort()).toEqual([palette[0], palette[1]].sort());
  });
});
