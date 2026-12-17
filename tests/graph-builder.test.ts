import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Project } from '../src/model/types';
import { emptyProject, newTable } from '../src/model/factory';
import { DEFAULT_SPEC, buildView, fieldsOf, levelsOf, lineFit } from '../src/builder/model';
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
    const spec = { ...DEFAULT_SPEC, x: key('Verbal score'), y: key('Math score'), color: key('Region'), panels: key('Year') };
    const v = buildView(fields, spec);
    expect(v.kind).toBe('scatter');
    expect(v.panels).toHaveLength(8);
    expect(v.panels.reduce((a, p) => a + p.points.length, 0)).toBe(408);
    expect(v.colorLevels).toHaveLength(4);
  });

  it('reads a number on X as groups for boxes', () => {
    const v = buildView(fields, { ...DEFAULT_SPEC, x: key('Year'), y: key('Math score'), mark: 'box' });
    expect(v.kind).toBe('categories');
    expect(v.xLevels).toHaveLength(8);
  });

  it('makes XY tables, linked fits and a layout for panels', () => {
    const spec = { ...DEFAULT_SPEC, x: key('Verbal score'), y: key('Math score'), color: key('Region'), panels: key('Year'), smoother: 'linear' as const };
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
    const spec = { ...DEFAULT_SPEC, x: key('Year'), y: key('Math score'), color: key('Region'), mark: 'bars' as const };
    const made = makeGraphs({ ...emptyProject(), tables: [table] }, table, fields, spec, buildView(fields, spec));
    const t = made.project.tables[1];
    expect(t.kind).toBe('grouped');
    expect(t.rowTitles).toHaveLength(8);
    expect(t.datasets).toHaveLength(4);
    const n = t.datasets.reduce((a, d) => a + d.values.flat().filter((v) => v !== null).length, 0);
    expect(n).toBe(408);
  });

  it('fits a straight line', () => {
    expect(lineFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])).toEqual({ slope: 2, intercept: 1 });
    expect(lineFit([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
  });
});
