import { describe, expect, it } from 'vitest';
import { findCells, replaceCells } from '../src/model/find';
import { newTable } from '../src/model/factory';

function xy() {
  const t = newTable('xy', 'T', { datasets: 2, rows: 4 });
  t.x = [0, 1, 2, 3];
  [[1.5, 2, 1.5, 9], [3, 1.5, null, 15]].forEach((col, i) => col.forEach((v, r) => (t.datasets[i].values[r][0] = v)));
  return t;
}

describe('find and replace', () => {
  it('finds whole values by number', () => {
    expect(findCells(xy(), '1.50', { part: false }).map((h) => `${h.r}:${h.col}`)).toEqual(['0:0', '1:1', '2:0']);
  });
  it('finds part of a cell, and can skip X', () => {
    expect(findCells(xy(), '5', { part: true }).length).toBe(4);
    expect(findCells(xy(), '1', { part: true, yOnly: true }).length).toBe(4);
    expect(findCells(xy(), '1', { part: true }).length).toBe(5);
  });
  it('replaces as one new table and leaves the old one alone', () => {
    const t = xy();
    const hits = findCells(t, '1.5');
    const r = replaceCells(t, hits, '1.5', '');
    expect(r.replaced).toBe(3);
    expect(r.table.datasets[0].values[0][0]).toBeNull();
    expect(t.datasets[0].values[0][0]).toBe(1.5);
  });
  it('skips replacements that would not be numbers', () => {
    const t = xy();
    const r = replaceCells(t, findCells(t, '9'), '9', 'n/a');
    expect(r.skipped).toBe(1);
    expect(r.table.datasets[0].values[3][0]).toBe(9);
  });
  it('replaces inside row titles', () => {
    const t = newTable('grouped', 'G', { datasets: 1, rows: 2, replicates: 1 });
    t.rowTitles = ['Male mice', 'Female mice'];
    const r = replaceCells(t, findCells(t, 'mice', { part: true }), 'mice', 'rats', { part: true });
    expect(r.table.rowTitles).toEqual(['Male rats', 'Female rats']);
  });
});
