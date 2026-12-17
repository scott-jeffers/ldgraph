import { describe, expect, it } from 'vitest';
import { autofill } from '../src/model/autofill';

describe('fill handle', () => {
  it('continues a numeric trend', () => {
    expect(autofill([1, 2], 3)).toEqual([3, 4, 5]);
    expect(autofill([10, 8], 2)).toEqual([6, 4]);
    expect(autofill([0.1, 0.2], 2)).toEqual([0.3, 0.4]);
    // Not evenly spaced: the least-squares line, as spreadsheets do.
    expect(autofill([1, 2, 4], 1)).toEqual([5.33333333333]);
  });
  it('copies one number, or counts with Ctrl', () => {
    expect(autofill([7], 3)).toEqual([7, 7, 7]);
    expect(autofill([7], 3, true)).toEqual([8, 9, 10]);
    expect(autofill([1, 2], 2, true)).toEqual([1, 2]);
  });
  it('counts up text that ends in a number', () => {
    expect(autofill(['Day 1'], 2)).toEqual(['Day 2', 'Day 3']);
    expect(autofill(['S009'], 2)).toEqual(['S010', 'S011']);
    expect(autofill(['Day 1', 'Day 3'], 2)).toEqual(['Day 5', 'Day 7']);
    expect(autofill(['Rat 2 (left)'], 1)).toEqual(['Rat 3 (left)']);
  });
  it('carries on day and month names', () => {
    expect(autofill(['Mon'], 3)).toEqual(['Tue', 'Wed', 'Thu']);
    expect(autofill(['December'], 2)).toEqual(['January', 'February']);
    expect(autofill(['FRIDAY'], 2)).toEqual(['SATURDAY', 'SUNDAY']);
  });
  it('repeats anything else', () => {
    expect(autofill(['WT', 'KO'], 3)).toEqual(['WT', 'KO', 'WT']);
    expect(autofill([1, null, 3], 4)).toEqual([1, null, 3, 1]);
    expect(autofill([], 2)).toEqual([null, null]);
  });
});
