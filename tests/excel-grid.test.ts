import { expect, it } from 'vitest';
import { cycleRef } from '../src/model/formula';
it('cycles', () => {
  expect(cycleRef('=A1+B2', 3)).toEqual({ text: '=$A$1+B2', caret: 5 });
  expect(cycleRef('=$A$1', 5)!.text).toBe('=A$1');
  expect(cycleRef('=A$1', 4)!.text).toBe('=$A1');
  expect(cycleRef('=$A1', 4)!.text).toBe('=A1');
  expect(cycleRef('=SUM(A1:B3)', 11)!.text).toBe('=SUM(A1:$B$3)');
});

import { applyWrites } from '../src/model/gridWrite';
import { newTable } from '../src/model/factory';
import { formulaAt as fAt } from '../src/model/formula';
it('writes many cells, formulas and row titles as one change', () => {
  const t = newTable('grouped', 'T', { datasets: 2, rows: 2 });
  const u = applyWrites(t, [
    { col: 0, rep: 0, row: 0, value: 3 },
    { col: 1, rep: 0, row: 4, value: '2.5' },
    { col: 1, rep: 0, row: 1, value: 'not a number' },
    { col: 0, rep: 0, row: 1, value: null, formula: '=A1*2' },
    { col: -2, rep: 0, row: 2, value: 'Third' },
  ]);
  expect(u.datasets[0].values[0][0]).toBe(3);
  expect(u.datasets[1].values[4][0]).toBe(2.5);
  expect(u.datasets[1].values[1][0]).toBeNull();
  expect(fAt(u, 0, 1, 0)).toBe('=A1*2');
  expect(u.rowTitles?.[2]).toBe('Third');
  const v = applyWrites(u, [{ col: 0, rep: 0, row: 1, value: 4, formula: null }]);
  expect(fAt(v, 0, 1, 0)).toBeUndefined();
});

import { formatNumber, remapGridRows, setGridView } from '../src/model/gridView';
import { formulaIssue, recalcProject, setFormula } from '../src/model/formula';
import { emptyProject } from '../src/model/factory';
import { insertRows, deleteRows } from '../src/model/edit';
it('writes numbers in a column format', () => {
  expect(formatNumber(1234.5678, { kind: 'fixed', decimals: 2 })).toBe('1234.57');
  expect(formatNumber(0.256, { kind: 'percent', decimals: 1 })).toBe('25.6%');
  expect(formatNumber(12345, { kind: 'scientific', decimals: 2 })).toBe('1.23E+04');
  expect(formatNumber(0.00012, { kind: 'scientific', decimals: 1 })).toBe('1.2E-04');
  expect(formatNumber(-1234567.8, { kind: 'thousands' })).toBe('−1,234,568');
  expect(formatNumber(3.5, undefined)).toBe('3.5');
});
it('keeps hidden rows and notes on their rows and drops empty settings', () => {
  let t = newTable('column', 'T', { datasets: 1, rows: 6 });
  t = setGridView(t, { hiddenRows: [2, 4], notes: { [`${t.datasets[0].id}:4:0`]: 'checked' } });
  const u = insertRows(t, 0, 1);
  expect(u.grid?.hiddenRows).toEqual([3, 5]);
  expect(Object.keys(u.grid!.notes!)).toEqual([`${t.datasets[0].id}:5:0`]);
  const v = deleteRows(u, [3]);
  expect(v.grid?.hiddenRows).toEqual([4]);
  expect(setGridView(v, { hiddenRows: [], notes: {} }).grid).toBeUndefined();
  expect(remapGridRows(newTable('column', 'T'), (r) => r).grid).toBeUndefined();
});
it('explains formula errors and where they come from', () => {
  let t = newTable('column', 'T', { datasets: 3, rows: 3 });
  t.datasets[0].values[0] = [6];
  t.datasets[1].values[0] = [0];
  t = setFormula(t, 2, 0, 0, '=A1/B1');
  t = setFormula(t, 2, 1, 0, '=C1+1');
  t = setFormula(t, 2, 2, 0, '=SQRT(-1)+Z1');
  const p = recalcProject({ ...emptyProject(), tables: [t] });
  const tb = p.tables[0];
  expect(formulaIssue(p, tb, '=A1/B1')).toMatchObject({ code: '#DIV/0!' });
  expect(formulaIssue(p, tb, '=C1+1')).toMatchObject({ code: '#DIV/0!', from: 'C1' });
  expect(formulaIssue(p, tb, '=Z1')).toMatchObject({ code: '#REF!' });
  expect(formulaIssue(p, tb, '=#REF+1')).toMatchObject({ code: '#REF!' });
  expect(formulaIssue(p, tb, '=FOO(1)')).toMatchObject({ code: '#NAME?' });
  expect(formulaIssue(p, tb, '=A1*2')).toBeNull();
});

import { readFileSync } from 'node:fs';
import { decodeProject } from '../src/io/shareLink';
it('keeps view settings in share links (v0.93.0 golden link)', () => {
  const p = decodeProject(readFileSync('tests/fixtures/share-links/v0.93.0-samples.txt', 'utf8').trim());
  const g = p.tables[0].grid!;
  expect(g.freezeFirst).toBe(true);
  expect(g.hiddenRows).toEqual([1]);
  expect(Object.values(g.formats!)[0]).toEqual({ kind: 'fixed', decimals: 3 });
  expect(Object.values(g.notes!)[0]).toBe('Checked twice');
});

import { argumentAt, completeFunction, partialName, suggestFunctions } from '../src/model/formulaHelp';
it('suggests functions and shows which argument is being typed', () => {
  expect(suggestFunctions('=AV', 3)).toEqual(['AVERAGE']);
  expect(suggestFunctions('=S', 2)).toEqual(['SUM', 'STDEV', 'SEM', 'SQRT']);
  expect(partialName('=B12', 4)).toBeNull();
  expect(suggestFunctions('5', 1)).toEqual([]);
  expect(completeFunction('=1+av', 5, 'AVERAGE')).toEqual({ text: '=1+AVERAGE(', caret: 11 });
  expect(argumentAt('=ROUND(A1, ', 11)).toEqual({ name: 'ROUND', arg: 1 });
  expect(argumentAt('=IF(SUM(A1:A3)>2, 1', 19)).toEqual({ name: 'IF', arg: 1 });
  expect(argumentAt('=SUM(A1)+', 9)).toBeNull();
});
