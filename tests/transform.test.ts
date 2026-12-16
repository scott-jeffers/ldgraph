import { describe as suite, expect, it } from 'vitest';
import { newTable } from '../src/model/factory';
import { normalizeTable, transformTable } from '../src/model/transform';

function table() {
  const t = newTable('xy', 'Dose', { datasets: 2, replicates: 2, rows: 3 });
  t.x = [1, 10, 100];
  t.datasets[0].values = [[1, 3], [10, 30], [0, null]];
  t.datasets[1].values = [[5, 5], [10, 20], [40, 40]];
  return t;
}

suite('transform and normalize', () => {
  it('transforms Y (blank where undefined) and X', () => {
    const t = table();
    const out = transformTable(t, t.datasets.map((d) => d.id), 'log10', 0, 'log10');
    expect(out.x).toEqual([0, 1, 2]);
    expect(out.datasets[0].values[0][1]).toBeCloseTo(Math.log10(3), 10);
    expect(out.datasets[0].values[2]).toEqual([null, null]);
    expect(out.id).not.toBe(t.id);
    expect(t.datasets[0].values[0]).toEqual([1, 3]);
  });
  it('applies Y × K to the chosen data sets only', () => {
    const t = table();
    const out = transformTable(t, [t.datasets[1].id], 'times', 2);
    expect(out.datasets).toHaveLength(1);
    expect(out.datasets[0].values[2]).toEqual([80, 80]);
  });
  it('normalizes each data set between the smallest and largest row mean', () => {
    const t = table();
    const out = normalizeTable(t, t.datasets.map((d) => d.id), { zero: 'min', hundred: 'max', as: 'percent' });
    // Data set B: row means 5, 15, 40 → 0%, 28.57%, 100%.
    expect(out.datasets[1].values[0]).toEqual([0, 0]);
    expect(out.datasets[1].values[1][1]).toBeCloseTo(((20 - 5) / 35) * 100, 9);
    expect(out.datasets[1].values[2]).toEqual([100, 100]);
    const f = normalizeTable(t, [t.datasets[1].id], { zero: 'zero', hundred: 40, as: 'fraction' });
    expect(f.datasets[0].values[0]).toEqual([0.125, 0.125]);
  });
});
