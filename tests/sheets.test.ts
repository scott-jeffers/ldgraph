import { describe, expect, it } from 'vitest';
import { emptyProject, newGraph, newTable } from '../src/model/factory';
import { duplicateFamily, duplicateSheet, moveSheet } from '../src/model/sheetOps';
import { tableCSV } from '../src/io/tableCSV';
import type { Analysis, Project } from '../src/model/types';

function project(): Project {
  const p = emptyProject();
  const t = newTable('column', 'Day 1', { datasets: 2, rows: 2 });
  t.datasets[0].values = [[1], [2]];
  t.datasets[1].values = [[3], [4]];
  t.datasets[1].excluded = [[true]];
  const other = newTable('xy', 'Other', { rows: 1 });
  const a: Analysis = { id: 'an1', name: 't test of Day 1', type: 'ttest', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} };
  const g = newGraph(t);
  g.options.comparisonsFrom = 'an1';
  p.tables = [t, other];
  p.analyses = [a, { ...a, id: 'an2', name: 'Other results', tableId: other.id, datasetIds: [] }, { ...a, id: 'an3', name: 'Second', datasetIds: [] }];
  p.graphs = [g, newGraph(other)];
  p.folders = [{ id: 'f1', name: 'Week 1', tableIds: [t.id] }];
  return p;
}

describe('sheet operations', () => {
  it('duplicates a table with its results and graphs, linked to the copy', () => {
    const p = project();
    const t = p.tables[0];
    const r = duplicateFamily(p, t.id)!;
    const copy = r.project.tables[1];
    expect(copy.name).toBe('Day 1 (copy)');
    expect(copy.datasets[0].id).not.toBe(t.datasets[0].id);
    expect(copy.datasets[1].values).toEqual([[3], [4]]);
    const an = r.project.analyses.filter((a) => a.tableId === copy.id);
    expect(an.map((a) => a.name)).toEqual(['t test of Day 1 (copy)', 'Second (copy)']);
    expect(an[0].datasetIds).toEqual(copy.datasets.map((d) => d.id));
    const g = r.project.graphs.find((x) => x.tableId === copy.id)!;
    expect(g.options.comparisonsFrom).toBe(an[0].id);
    expect(r.project.folders![0].tableIds).toEqual([t.id, copy.id]);
    // The original is untouched.
    expect(r.project.analyses.filter((a) => a.tableId === t.id)).toHaveLength(2);
    expect(p.tables).toHaveLength(2);
  });

  it('can start the copy empty, ready for new data', () => {
    const p = project();
    const copy = duplicateFamily(p, p.tables[0].id, false)!.project.tables[1];
    expect(copy.datasets.every((d) => d.values.every((row) => row.every((v) => v === null)))).toBe(true);
    expect(copy.datasets[1].excluded).toBeUndefined();
  });

  it('duplicates single sheets next to the original', () => {
    const p = project();
    const r = duplicateSheet(p, { kind: 'analysis', id: 'an1' })!;
    expect(r.project.analyses.map((a) => a.name)).toEqual(['t test of Day 1', 't test of Day 1 (copy)', 'Other results', 'Second']);
    const r2 = duplicateSheet(r.project, { kind: 'analysis', id: 'an1' })!;
    expect(r2.project.analyses[1].name).toBe('t test of Day 1 (copy 2)');
  });

  it('moves results among those of the same table', () => {
    const p = project();
    const moved = moveSheet(p, { kind: 'analysis', id: 'an3' }, -1);
    expect(moved.analyses.map((a) => a.id)).toEqual(['an3', 'an2', 'an1']);
    expect(moveSheet(moved, { kind: 'analysis', id: 'an3' }, -1)).toBe(moved);
  });

  it('writes a table as CSV', () => {
    const t = newTable('grouped', 'G', { datasets: 1, replicates: 2, rows: 2 });
    t.xTitle = 'Dose';
    t.rowTitles = ['Low, 1 mg', 'High'];
    t.datasets[0].title = 'Drug "A"';
    t.datasets[0].values = [[1, 2], [3, null]];
    expect(tableCSV(t)).toBe('Dose,"Drug ""A"": Y1","Drug ""A"": Y2"\r\n"Low, 1 mg",1,2\r\nHigh,3,\r\n');
  });
});
