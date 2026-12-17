import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { findTool } from '../src/api/tools';

const R = (ref as unknown as { multivariate: Record<string, any> }).multivariate;
const run = (args: Record<string, unknown>) => findTool('advanced_analysis')!.run(args) as { text: string; data: Record<string, any> };

describe('advanced_analysis tool', () => {
  it('runs a discriminant analysis from named columns, with text groups', () => {
    const names = ['setosa', 'versicolor', 'virginica'];
    const X = R.lda.X as number[][];
    const cols = ['Sepal length', 'Sepal width', 'Petal length', 'Petal width'].map((name, j) => ({ name, values: X.map((r) => r[j]) }));
    const out = run({ method: 'discriminant', columns: [...cols, { name: 'Species', values: (R.lda.g as number[]).map((g) => names[g]) }], options: { group: 'Species' } });
    expect(out.text).toContain("Wilks' lambda");
    expect(out.data.accuracy).toBeCloseTo(0.98, 6);
    expect(out.data.groups).toEqual(names);
  });
  it('runs a factor analysis and leaves out rows with a missing value', () => {
    const X = R.factor.X as number[][];
    const cols = Array.from({ length: 6 }, (_, j) => ({ name: `Item ${j + 1}`, values: X.map((r, i) => (i === 0 && j === 2 ? null : r[j])) }));
    const out = run({ method: 'factor', columns: cols });
    expect(out.data.nFactors).toBe(2);
    expect(out.data.rows_used).toBe(119);
    expect(out.text).toContain('1 of 120 rows had a missing value');
  });
  it('runs PLS and says when the model does not predict', () => {
    const X = R.pls.X as number[][];
    const Y = R.pls.Y as number[][];
    const cols = [...['Chins', 'Situps', 'Jumps'].map((name, j) => ({ name, values: X.map((r) => r[j]) })), ...['Weight', 'Waist', 'Pulse'].map((name, j) => ({ name, values: Y.map((r) => r[j]) }))];
    const out = run({ method: 'pls', columns: cols, options: { responses: ['Weight', 'Waist', 'Pulse'] } });
    expect(out.data.n_components).toBe(1);
    expect(out.text).toContain('does not predict new rows better than the mean');
  });
  it('explains bad input', () => {
    expect(() => run({ method: 'discriminant', columns: [{ name: 'a', values: [1, 2] }] })).toThrow(/options.group/);
    expect(() => run({ method: 'nope', columns: [] })).toThrow(/method must be one of/);
    expect(() => run({ method: 'factor', columns: [{ name: 'a', values: [1] }, { name: 'b', values: [1, 2] }] })).toThrow(/same number of values/);
  });
});

describe('advanced_analysis: time series and reliability growth', () => {
  const T = (ref as unknown as { timeseries: Record<string, any>; growth: Record<string, any> });
  it('reads a series, decomposes it and forecasts', () => {
    const out = run({ method: 'time_series', columns: [{ name: 'Sales', values: [null, ...T.timeseries.decomp.y, null] }], options: { period: 12, horizon: 6 } });
    expect(out.data.n).toBe(60);
    expect(out.data.forecast).toHaveLength(6);
    expect(out.text).toContain('Seasonal decomposition');
    expect(() => run({ method: 'time_series', columns: [{ name: 's', values: [1, 2, null, 4, 5, 6, 7, 8, 9, 10, 11] }] })).toThrow(/gap/);
  });
  it('fits Crow-AMSAA and finds the time to a target MTBF', () => {
    const out = run({ method: 'reliability_growth', columns: [{ name: 'Hours', values: T.growth.times }], options: { total_time: 600, target_mtbf: 100 } });
    expect(out.data.beta).toBeCloseTo(T.growth.time.beta, 10);
    expect(out.text).toContain('reliability is growing');
    expect(out.text).toContain('Test time to reach an MTBF of 100');
  });
});
