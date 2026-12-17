import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Project } from '../src/model/types';
import { emptyProject, newTable } from '../src/model/factory';
import { DEFAULT_SPEC, buildView, fieldsOf, grouping, guessZone, levelsOf, lineFit, place } from '../src/builder/model';
import { makeGraphs } from '../src/builder/make';
import { codeFor, setLabels, toCategories, toNumbers } from '../src/model/levels';
import { EXAMPLES } from '../src/examples';
import { exampleFileTables } from '../src/io/openExample';
import { encodeProject, decodeProject } from '../src/io/shareLink';

const file = readFileSync('public/examples/state_scores.ldgraph', 'utf8');
const ex = EXAMPLES.find((e) => e.id === 'state_scores')!;
const table = exampleFileTables(ex, file)[0];

describe('category columns', () => {
  it('stores labels as codes and adds new ones', () => {
    expect(codeFor(['a', 'b'], 'B')).toEqual({ code: 2, levels: ['a', 'b'] });
    expect(codeFor(['a'], 'c')).toEqual({ code: 2, levels: ['a', 'c'] });
    expect(codeFor(['a'], '  ').code).toBeNull();
    const t = newTable('multi', 'T', { datasets: 1, rows: 3 });
    const u = setLabels(toCategories(t, 0), 0, [
      { row: 0, rep: 0, text: 'Low' },
      { row: 1, rep: 0, text: 'High' },
      { row: 2, rep: 0, text: 'low' },
    ]);
    expect(u.datasets[0].levels).toEqual(['Low', 'High']);
    expect(u.datasets[0].values.map((r) => r[0])).toEqual([1, 2, 1]);
  });
  it('turns numbers into categories and back', () => {
    const t = newTable('multi', 'T', { datasets: 1, rows: 3 });
    t.datasets[0].values = [[2008], [2001], [2008]];
    const c = toCategories(t, 0);
    expect(c.datasets[0].levels).toEqual(['2001', '2008']);
    expect(toNumbers(c, 0).datasets[0]).toMatchObject({ values: [[2008], [2001], [2008]] });
    expect(toNumbers(c, 0).datasets[0].levels).toBeUndefined();
  });
});

describe('state test scores example', () => {
  it('is synthetic, 408 rows, with text categories', () => {
    expect(ex.synthetic).toBe(true);
    expect(table.kind).toBe('multi');
    expect(table.datasets[0].values.length).toBe(408);
    expect(table.datasets[0].levels).toHaveLength(51);
    expect(table.datasets[1].levels).toEqual(['Northeast', 'Midwest', 'South', 'West']);
    const p = JSON.parse(file) as Project;
    expect(p.info.notes).toMatch(/none are real scores/);
  });
  it('survives a share link', () => {
    const p = { ...emptyProject(), tables: [table] };
    expect(decodeProject(encodeProject(p)).tables[0].datasets[1].levels).toEqual(table.datasets[1].levels);
  });
});

describe('graph builder', () => {
  const fields = fieldsOf(table);
  const key = (name: string) => fields.find((f) => f.name === name)!.key;

  it('reads columns as number and category fields', () => {
    expect(fields.find((f) => f.name === 'Region')!.kind).toBe('category');
    expect(fields.find((f) => f.name === 'Math score')!.kind).toBe('number');
    expect(levelsOf(fields.find((f) => f.name === 'Year')!)).toEqual(['2001', '2002', '2003', '2004', '2005', '2006', '2007', '2008']);
  });

  it('asks for Y first, then makes a scatter in panels', () => {
    expect(buildView(fields, DEFAULT_SPEC).kind).toBe('empty');
    const spec = { ...DEFAULT_SPEC, x: key('Verbal score'), y: [key('Math score')], color: key('Region'), across: key('Year') };
    const v = buildView(fields, spec);
    expect(v.kind).toBe('scatter');
    expect(v.panels).toHaveLength(8);
    expect(v.panels.reduce((a, p) => a + p.points.length, 0)).toBe(408);
    expect(v.colorLevels).toHaveLength(4);
  });

  it('reads a number on X as groups for boxes', () => {
    const v = buildView(fields, { ...DEFAULT_SPEC, x: key('Year'), y: [key('Math score')], mark: 'box' });
    expect(v.kind).toBe('categories');
    expect(v.xLevels).toHaveLength(8);
  });

  it('makes XY tables, linked fits and a layout for panels', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Verbal score'), y: [key('Math score')], color: key('Region'), across: key('Year'), trend: 'linear' as const };
    const p0 = { ...emptyProject(), tables: [table] };
    const made = makeGraphs(p0, table, fields, spec, buildView(fields, spec));
    expect(made.graphIds).toHaveLength(8);
    const t = made.project.tables[1];
    expect(t.kind).toBe('xy');
    expect(t.datasets.map((d) => d.title)).toHaveLength(4);
    expect(made.project.analyses).toHaveLength(8);
    expect(made.project.graphs.find((g) => g.id === made.graphIds[0])!.options.fitFrom).toBe(made.project.analyses[0].id);
    expect(made.project.layouts?.[0].panels.filter(Boolean)).toHaveLength(8);
    expect(made.project.folders?.[0].tableIds).toHaveLength(8);
    // Shared axes: the same range in every panel.
    const ranges = new Set(made.graphIds.map((id) => JSON.stringify([made.project.graphs.find((g) => g.id === id)!.options.yMin, made.project.graphs.find((g) => g.id === id)!.options.yMax])));
    expect(ranges.size).toBe(1);
  });

  it('makes a grouped table for categories split by color', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Year'), y: [key('Math score')], color: key('Region'), mark: 'bars' as const };
    const made = makeGraphs({ ...emptyProject(), tables: [table] }, table, fields, spec, buildView(fields, spec));
    const t = made.project.tables[1];
    expect(t.kind).toBe('grouped');
    expect(t.rowTitles).toHaveLength(8);
    expect(t.datasets).toHaveLength(4);
    const n = t.datasets.reduce((a, d) => a + d.values.flat().filter((v) => v !== null).length, 0);
    expect(n).toBe(408);
  });

  it('splits across and down into a grid, and bins a number column', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Verbal score'), y: [key('Math score')], across: key('Region'), down: key('Year') };
    const v = buildView(fields, spec);
    expect(v.grid?.cols).toHaveLength(4);
    expect(v.grid?.rows).toHaveLength(8);
    expect(v.panels).toHaveLength(32);
    expect(v.panels.reduce((a, p) => a + p.points.length, 0)).toBe(408);
    const g = grouping(fields.find((f) => f.name === 'Population (millions)')!);
    expect(g.levels).toHaveLength(5);
    const made = makeGraphs({ ...emptyProject(), tables: [table] }, table, fields, spec, v);
    expect(made.project.layouts?.[0].cols).toBe(4);
    expect(made.project.layouts?.[0].rows).toBe(6);
  });

  it('draws several Y columns together and filters and orders groups', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Region'), y: [key('Math score'), key('Verbal score')], keep: { key: key('Year'), levels: ['2008'] }, order: 'down' as const };
    const v = buildView(fields, spec);
    expect(v.colorLevels).toEqual(['Math score', 'Verbal score']);
    expect(v.panels[0].points).toHaveLength(102);
    const mean = (lv: string) => {
      const ys = v.panels[0].points.filter((p) => p.x === lv).map((p) => p.y);
      return ys.reduce((a, b) => a + b, 0) / ys.length;
    };
    expect(mean(v.xLevels[0])).toBeGreaterThanOrEqual(mean(v.xLevels[3]));
  });

  it('guesses zones and moves columns between them', () => {
    const f = (n: string) => fields.find((x) => x.name === n)!;
    let s = DEFAULT_SPEC;
    s = place(s, guessZone(f('Math score'), s), key('Math score'));
    expect(s.y).toEqual([key('Math score')]);
    s = place(s, guessZone(f('Region'), s), key('Region'));
    expect(s.x).toBe(key('Region'));
    s = place(s, 'color', key('Region'));
    expect(s.x).toBeUndefined();
    expect(s.color).toBe(key('Region'));
    s = place(s, 'y', key('Verbal score'), true);
    expect(s.y).toHaveLength(2);
  });

  it('carries picked colors, error bars and stacking to the made graph', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Year'), y: [key('Math score')], color: key('Region'), mark: 'bars' as const, stacked: true, errors: 'sem' as const, colors: { West: '#E69F00' }, caption: true };
    const made = makeGraphs({ ...emptyProject(), tables: [table] }, table, fields, spec, buildView(fields, spec));
    const g = made.project.graphs[0];
    const t = made.project.tables[1];
    expect(g.options.style).toBe('stacked');
    expect(g.options.errorBar).toBe('sem');
    expect(g.options.series?.[t.datasets.find((d) => d.title === 'West')!.id]?.color).toBe('#E69F00');
    expect(g.options.notes?.[0].text).toMatch(/^N 408, mean/);
  });

  it('fits a straight line', () => {
    expect(lineFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])).toEqual({ slope: 2, intercept: 1 });
    expect(lineFit([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
  });
});
