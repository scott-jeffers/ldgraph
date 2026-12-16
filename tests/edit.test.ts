import { describe, expect, it } from 'vitest';
import { newTable } from '../src/model/factory';
import { deleteDataSets, deleteRows, excludedCount, insertDataSet, insertRows, moveDataSet, replicatesLoseData, series, setExcluded, setReplicates, sortRows, withoutExcluded } from '../src/model/edit';
import { SAMPLES } from '../src/model/samples';
import { runAnalysis } from '../src/analysis/run';
import type { Analysis, DataTable } from '../src/model/types';

function xy(): DataTable {
  const t = newTable('xy', 'T', { datasets: 2, replicates: 2, rows: 3 });
  t.x = [1, 2, 3];
  t.datasets[0].values = [[10, 11], [20, 21], [30, 31]];
  t.datasets[1].values = [[1, null], [2, null], [3, null]];
  return t;
}

describe('table edits', () => {
  it('inserts and deletes rows, keeping X, values and exclusions together', () => {
    let t = setExcluded(xy(), [[0, 1, 1]], true);
    t = insertRows(t, 1, 2);
    expect(t.x).toEqual([1, null, null, 2, 3]);
    expect(t.datasets[0].values[3]).toEqual([20, 21]);
    expect(t.datasets[0].excluded?.[3]?.[1]).toBe(true);
    t = deleteRows(t, [1, 2, 4]);
    expect(t.x).toEqual([1, 2]);
    expect(t.datasets[1].values).toEqual([[1, null], [2, null]]);
    expect(t.datasets[0].excluded?.[1]?.[1]).toBe(true);
  });

  it('inserts, moves and deletes data sets but always keeps one', () => {
    let t = insertDataSet(xy(), 1);
    expect(t.datasets).toHaveLength(3);
    expect(t.datasets[1].values).toHaveLength(3);
    expect(new Set(t.datasets.map((d) => d.title)).size).toBe(3);
    const ids = t.datasets.map((d) => d.id);
    t = moveDataSet(t, 0, 2);
    expect(t.datasets.map((d) => d.id)).toEqual([ids[1], ids[2], ids[0]]);
    t = deleteDataSets(t, [0, 1]);
    expect(t.datasets.map((d) => d.id)).toEqual([ids[0]]);
    expect(deleteDataSets(t, [0])).toBe(t);
  });

  it('sorts whole rows by a column, blanks last', () => {
    const t = xy();
    t.x = [3, null, 1];
    const s = sortRows(t, { col: -1, rep: 0 }, 1);
    expect(s.x).toEqual([1, 3, null]);
    expect(s.datasets[0].values.map((r) => r[0])).toEqual([30, 10, 20]);
    expect(sortRows(t, { col: 0, rep: 0 }, -1).datasets[0].values.map((r) => r[0])).toEqual([30, 20, 10]);
  });

  it('fills series by adding or multiplying', () => {
    expect(series(1, 2, 4, 'add')).toEqual([1, 2, 3, 4]);
    expect(series(0.1, 0.2, 3, 'add')).toEqual([0.1, 0.2, 0.3]);
    expect(series(0.1, 1, 4, 'multiply')).toEqual([0.1, 1, 10, 100]);
    expect(series(5, null, 3, 'add')).toEqual([5, 6, 7]);
    expect(series(3, null, 3, 'multiply')).toEqual([3, 30, 300]);
  });

  it('changes replicates and says when values would be lost', () => {
    const t = xy();
    expect(replicatesLoseData(t, 1)).toBe(true);
    expect(replicatesLoseData(t, 3)).toBe(false);
    expect(setReplicates(t, 3).datasets[0].values[0]).toEqual([10, 11, null]);
  });
});

describe('excluded values', () => {
  it('blank out excluded values for analyses and graphs only', () => {
    const t = setExcluded(xy(), [[0, 0, 1], [1, 2, 0]], true);
    expect(excludedCount(t)).toBe(2);
    const w = withoutExcluded(t);
    expect(w.datasets[0].values[0]).toEqual([10, null]);
    expect(w.datasets[1].values[2]).toEqual([null, null]);
    expect(t.datasets[0].values[0]).toEqual([10, 11]);
    const back = setExcluded(t, [[0, 0, 1], [1, 2, 0]], false);
    expect(excludedCount(back)).toBe(0);
    expect(back.datasets[0].excluded).toBeUndefined();
  });

  it('give the same ANOVA as deleting the values, and say so on the results', () => {
    const t = SAMPLES[0].build();
    const ex = setExcluded(t, [[0, 0, 0], [2, 3, 0]], true);
    const a: Analysis = { id: 'a', name: 'ANOVA', type: 'anova1', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} };
    const out = runAnalysis(a, ex);
    const deleted = structuredClone(t);
    deleted.datasets[0].values[0][0] = null;
    deleted.datasets[2].values[3][0] = null;
    const ref = runAnalysis(a, deleted);
    const strip = (o: typeof out) => JSON.stringify(o.tabs.map((x) => ({ ...x, rows: x.rows.filter((r) => r.label !== 'Excluded values') })));
    expect(strip(out)).toBe(strip(ref));
    expect(out.summary).toBe(ref.summary);
    const text = JSON.stringify(out.tabs);
    expect(text).toContain('Excluded values');
  });
});
