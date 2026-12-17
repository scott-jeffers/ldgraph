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
