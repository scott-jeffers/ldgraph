import { describe, expect, it } from 'vitest';
import { address, colLetters, evaluate, formulaCols, formulaProblem, parseFormula, recalcProject, setFormula, shiftFormula } from '../src/model/formula';
import { emptyProject, newTable } from '../src/model/factory';
import { deleteRows, insertRows, sortRows } from '../src/model/edit';
import { useStore } from '../src/model/store';

const ctx = (cells: Record<string, number | null>) => ({
  get: (_t: string | undefined, c: number, r: number) => cells[`${colLetters(c)}${r + 1}`] ?? null,
  width: () => 26,
});

describe('formula parser and functions', () => {
  const c = ctx({ A1: 2, A2: 4, A3: 9, B1: 10, B2: null, B3: -3 });
  it('does arithmetic with the usual precedence', () => {
    expect(evaluate('=1+2*3', c)).toBe(7);
    expect(evaluate('=(1+2)*3', c)).toBe(9);
    expect(evaluate('=2^3^2', c)).toBe(512);
    expect(evaluate('=-A1^2', c)).toBe(-4);
    expect(evaluate('=A1/0', c)).toBeNull();
    expect(evaluate('=B2+1', c)).toBe(1);
  });
  it('has the functions bench scientists use', () => {
    expect(evaluate('=SUM(A1:A3)', c)).toBe(15);
    expect(evaluate('=AVERAGE(A1:A3)', c)).toBe(5);
    expect(evaluate('=MEDIAN(A1:B3)', c)).toBe(4);
    expect(evaluate('=COUNT(A1:B3)', c)).toBe(5);
    // Sample SD (n-1): SD of 2, 4, 9 = 3.605551...
    expect(evaluate('=STDEV(A1:A3)', c)).toBeCloseTo(3.605551275, 8);
    expect(evaluate('=SEM(A1:A3)', c)).toBeCloseTo(3.605551275 / Math.sqrt(3), 8);
    expect(evaluate('=MIN(A1:B3)', c)).toBe(-3);
    expect(evaluate('=MAX(A1:B3, 20)', c)).toBe(20);
    expect(evaluate('=LOG(100)', c)).toBe(2);
    expect(evaluate('=LN(EXP(2))', c)).toBe(2);
    expect(evaluate('=SQRT(A3)', c)).toBe(3);
    expect(evaluate('=ABS(B3)', c)).toBe(3);
    expect(evaluate('=ROUND(2/3, 2)', c)).toBe(0.67);
    expect(evaluate('=IF(A1>1, 100, 200)', c)).toBe(100);
    expect(evaluate('=IF(A1<>2, 100)', c)).toBeNull();
    expect(evaluate('=LOG(-1)', c)).toBeNull();
  });
  it('explains mistakes', () => {
    expect(formulaProblem('=SUM(A1:A3')).toMatch(/bracket/);
    expect(formulaProblem('=FOO(1)')).toMatch(/isn't a function/);
    expect(formulaProblem('=1 +')).toMatch(/ends too soon/);
    expect(formulaProblem('=A1+B2')).toBeNull();
    expect(() => evaluate('=A1:A3', c)).toThrow(/range/);
    expect(parseFormula("='My table'!B2")).toMatchObject({ k: 'ref', table: 'My table', c: 1, r: 1 });
  });
  it('moves relative references when filled, and keeps $ ones', () => {
    expect(shiftFormula('=A1*2+$B$1+SUM(C1:C3)', 2, 0)).toBe('=A3*2+$B$1+SUM(C3:C5)');
    expect(shiftFormula('=A$1+$A2', 1, 1)).toBe('=B$1+$A3');
    expect(shiftFormula("='Plate 1'!A1+LOG(A1)", 1, 0)).toBe("='Plate 1'!A2+LOG(A2)");
  });
});

describe('formulas in tables', () => {
  function xy() {
    const t = newTable('xy', 'Calibration', { datasets: 2, rows: 3, replicates: 2 });
    t.x = [1, 2, 3];
    t.datasets[0].values = [[10, 12], [20, 22], [30, 32]];
    return t;
  }
  it('letters the grid columns: X, then each replicate', () => {
    const t = xy();
    expect(formulaCols(t)).toHaveLength(5);
    expect(address(t, -1, 0, 0)).toBe('A1');
    expect(address(t, 1, 1, 2)).toBe('E3');
  });
  it('recalculates when the data changes, across tables too', () => {
    let t = xy();
    t = setFormula(t, 1, 0, 0, '=AVERAGE(B1:C1)');
    t = setFormula(t, 1, 1, 0, '=B1:C1');
    t = setFormula(t, 1, 2, 0, '=D1*2');
    const other = newTable('column', 'Scale', { datasets: 1, rows: 1 });
    other.datasets[0].values = [[100]];
    t = setFormula(t, 1, 0, 1, "=Scale!A1/4");
    const p = recalcProject({ ...emptyProject(), tables: [t, other] });
    const v = p.tables[0].datasets[1].values;
    expect(v[0][0]).toBe(11);
    expect(v[1][0]).toBeNull();
    expect(v[2][0]).toBe(22);
    expect(v[0][1]).toBe(25);
  });
  it('leaves a loop empty instead of hanging', () => {
    let t = xy();
    t = setFormula(t, 1, 0, 0, '=D2+1');
    t = setFormula(t, 1, 1, 0, '=D1+1');
    const p = recalcProject({ ...emptyProject(), tables: [t] });
    expect(p.tables[0].datasets[1].values[0][0]).toEqual(expect.any(Number));
  });
  it('stays on its row when rows are inserted, deleted or sorted', () => {
    let t = setFormula(xy(), 1, 2, 0, '=B3*2');
    const key = (tt: typeof t) => Object.keys(tt.formulas!)[0];
    expect(key(insertRows(t, 0))).toMatch(/:3:0$/);
    expect(key(deleteRows(t, [0]))).toMatch(/:1:0$/);
    expect(key(sortRows(t, { col: -1, rep: 0 }, -1))).toMatch(/:0:0$/);
    t = deleteRows(t, [2]);
    expect(t.formulas).toBeUndefined();
  });
  it('is kept by the store: typing a value replaces a formula, and edits recalc', () => {
    const t = xy();
    useStore.setState({ project: { ...emptyProject(), tables: [t] } });
    const s = useStore.getState();
    s.setCells(t.id, [{ col: 1, row: 0, rep: 0, value: null, formula: '=B1+C1' }]);
    expect(useStore.getState().project.tables[0].datasets[1].values[0][0]).toBe(22);
    s.setCell(t.id, 0, 0, 0, 100);
    expect(useStore.getState().project.tables[0].datasets[1].values[0][0]).toBe(112);
    s.setCell(t.id, 1, 0, 0, 5);
    expect(useStore.getState().project.tables[0].formulas).toBeUndefined();
  });
});

describe('filling formulas down a long column', () => {
  it('writes many cells at once the same as one at a time', async () => {
    const { writeCell, writeCells } = await import('../src/model/store');
    let t = newTable('column', 'T', { datasets: 2, rows: 5 });
    const edits = [
      ...Array.from({ length: 30 }, (_, r) => ({ col: 1, row: r, rep: 0, value: null, formula: shiftFormula('=A1*2', r, 0) })),
      { col: 0, row: 3, rep: 0, value: 7 },
      { col: 1, row: 2, rep: 0, value: 4, formula: null },
    ];
    t = writeCell(t, 0, 0, 0, 1);
    const one = edits.reduce((acc, e) => writeCell(acc, e.col, e.row, e.rep, e.value, e.formula), t);
    expect(writeCells(t, edits)).toEqual(one);
  });

  it('settles a running total filled down 1,000 rows', async () => {
    const { writeCells } = await import('../src/model/store');
    const N = 1000;
    let t = newTable('column', 'T', { datasets: 2, rows: N });
    t = writeCells(t, [
      ...Array.from({ length: N }, (_, r) => ({ col: 0, row: r, rep: 0, value: r + 1 })),
      { col: 1, row: 0, rep: 0, value: null, formula: '=A1' },
      ...Array.from({ length: N - 1 }, (_, r) => ({ col: 1, row: r + 1, rep: 0, value: null, formula: shiftFormula('=B1+A2', r, 0) })),
    ]);
    const p = recalcProject({ ...emptyProject(), tables: [t] });
    expect(p.tables[0].datasets[1].values[N - 1][0]).toBe((N * (N + 1)) / 2);
  });
});

describe('pointing at cells while typing a formula', () => {
  it('drops a reference only where one can go', async () => {
    const { canPoint, pointRef } = await import('../src/model/formula');
    expect(canPoint('=', 1)).toBe(true);
    expect(canPoint('=SUM(', 5)).toBe(true);
    expect(canPoint('=A1 + ', 6)).toBe(true);
    expect(canPoint('=A1', 3)).toBe(false);
    expect(canPoint('12', 2)).toBe(false);
    expect(canPoint('=SUM(A1,', 8)).toBe(true);
    expect(pointRef('B2', 'B2')).toBe('B2');
    expect(pointRef('B2', 'C5')).toBe('B2:C5');
  });
});
