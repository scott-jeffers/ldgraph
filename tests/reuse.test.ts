import { describe, expect, it } from 'vitest';
import { emptyProject, newTable } from '../src/model/factory';
import { resultNumber, runOnTables, similarTables, tableFromResults } from '../src/model/reuse';
import type { Analysis } from '../src/model/types';

function project() {
  const p = emptyProject();
  const a = newTable('column', 'Day 1', { datasets: 3 });
  const b = newTable('column', 'Day 2', { datasets: 3 });
  const c = newTable('column', 'Day 3', { datasets: 2 });
  const x = newTable('xy', 'Curve', { datasets: 1 });
  p.tables.push(a, b, c, x);
  const an: Analysis = { id: 'an1', name: 'Unpaired t test', type: 'ttest' as Analysis['type'], tableId: a.id, datasetIds: [a.datasets[0].id, a.datasets[2].id], options: { paired: false } as Analysis['options'] };
  const all: Analysis = { id: 'an2', name: 'One-way ANOVA', type: 'anova1' as Analysis['type'], tableId: a.id, datasetIds: a.datasets.map((d) => d.id), options: {} };
  p.analyses.push(an, all);
  return { p, a, b, c, x };
}

describe('run one analysis on other tables', () => {
  it('offers only tables of the same kind', () => {
    const { p, b, c } = project();
    expect(similarTables(p, 'an1').map((t) => t.id)).toEqual([b.id, c.id]);
  });
  it('matches data sets by position and keeps the settings', () => {
    const { p, b, c } = project();
    const r = runOnTables(p, 'an1', [b.id, c.id]);
    const [cb, cc] = r.created.map((id) => r.project.analyses.find((x) => x.id === id)!);
    expect(cb.datasetIds).toEqual([b.datasets[0].id, b.datasets[2].id]);
    expect(cb.options).toEqual({ paired: false });
    expect(cb.name).toBe('Unpaired t test of Day 2');
    // Day 3 has no third column, so only the first matches.
    expect(cc.datasetIds).toEqual([c.datasets[0].id]);
  });
  it('uses every data set when the original did', () => {
    const { p, c } = project();
    const r = runOnTables(p, 'an2', [c.id]);
    expect(r.project.analyses.at(-1)!.datasetIds).toEqual(c.datasets.map((d) => d.id));
  });
});

describe('results to a data table', () => {
  it('reads plain numbers only', () => {
    expect(resultNumber('0.0123')).toBe(0.0123);
    expect(resultNumber('−2.5')).toBe(-2.5);
    expect(resultNumber('12,500')).toBe(12500);
    expect(resultNumber('<0.0001')).toBeNull();
    expect(resultNumber('1.2 to 3.4')).toBeNull();
    expect(resultNumber('Yes')).toBeNull();
  });
  it('keeps numeric rows and every column', () => {
    const t = tableFromResults(
      {
        name: 'Descriptive statistics',
        columns: ['WT', 'KO'],
        rows: [
          { label: 'Number of values', values: ['5', '6'] },
          { label: 'Spread', section: true },
          { label: 'Mean', values: ['2.3', '1.1'] },
          { label: 'Normal?', values: ['Yes', 'No'] },
        ],
      },
      'Stats',
    )!;
    expect(t.kind).toBe('grouped');
    expect(t.rowTitles).toEqual(['Number of values', 'Mean']);
    expect(t.datasets.map((d) => d.title)).toEqual(['WT', 'KO']);
    expect(t.datasets[1].values).toEqual([[6], [1.1]]);
  });
  it('takes blank headings from a text heading row and drops empty columns', () => {
    const t = tableFromResults(
      {
        name: 'ANOVA table',
        columns: ['', '', '', '', '', ''],
        rows: [
          { label: 'ANOVA table', values: ['SS', 'DF', 'MS', 'F (DFn, DFd)', 'P value'] },
          { label: 'Treatment', values: ['22.5', '2', '11.25', 'F (2, 12) = 72', '<0.0001'] },
          { label: 'Residual', values: ['1.875', '12', '0.1563', '', ''] },
        ],
      },
      'ANOVA',
    )!;
    expect(t.datasets.map((d) => d.title)).toEqual(['SS', 'DF', 'MS']);
    expect(t.rowTitles).toEqual(['Treatment', 'Residual']);
  });
});
