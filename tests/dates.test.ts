import { describe, expect, it } from 'vitest';
import { dateTicks, formatDate, looksLikeDates, parseDate } from '../src/model/dates';

// Day numbers from Python: (date(y, m, d) - date(1970, 1, 1)).days
const D20240315 = 19797;

describe('dates as X values', () => {
  it('reads the common ways of writing a date', () => {
    for (const s of ['2024-03-15', '2024/3/15', '3/15/2024', '15/3/2024', '15 Mar 2024', 'March 15, 2024', '15-mar-24'])
      expect(parseDate(s)?.days, s).toBe(D20240315);
    expect(parseDate('2024-02-29')?.days).toBe(19782);
    expect(parseDate('12/31/99')?.days).toBe(10956);
  });
  it('reads times of day', () => {
    expect(parseDate('2024-03-15 18:00')).toEqual({ days: D20240315 + 0.75, time: true });
    expect(parseDate('2024-03-15T06:00:00Z')?.days).toBe(D20240315 + 0.25);
    expect(parseDate('3/15/2024 6:00 pm')?.days).toBe(D20240315 + 0.75);
  });
  it('rejects things that are not dates', () => {
    for (const s of ['', '42', '2024-02-30', '13/13/2024', 'Control', '2024-03-15 25:00']) expect(parseDate(s), s).toBeNull();
  });
  it('writes dates back', () => {
    expect(formatDate(D20240315, 'date')).toBe('2024-03-15');
    expect(formatDate(D20240315 + 0.75, 'datetime')).toBe('2024-03-15 18:00');
    expect(formatDate(D20240315 + 0.5 + 30 / 86400, 'datetime')).toBe('2024-03-15 12:00:30');
  });
  it('spots a column of dates', () => {
    expect(looksLikeDates(['2024-03-15', '2024-03-16', ''])).toBe('date');
    expect(looksLikeDates(['2024-03-15 08:00', '2024-03-15 20:30'])).toBe('datetime');
    expect(looksLikeDates(['1', '2024-03-15'])).toBeNull();
    expect(looksLikeDates(['Control', 'Treated'])).toBeNull();
  });
  it('puts ticks on calendar boundaries', () => {
    const month = dateTicks(D20240315, D20240315 + 160);
    expect(month.map((t) => t.label)).toEqual(['Apr 2024', 'May', 'Jun', 'Jul', 'Aug']);
    expect(month.every((t) => formatDate(t.v, 'date').endsWith('-01'))).toBe(true);
    const week = dateTicks(D20240315, D20240315 + 30);
    expect(week.every((t) => new Date(t.v * 86400000).getUTCDay() === 1)).toBe(true);
    expect(dateTicks(D20240315, D20240315 + 1).map((t) => t.label)[0]).toBe('Mar 15 00:00');
    expect(dateTicks(19727, 19851, 3).length).toBeGreaterThanOrEqual(2);
    expect(dateTicks(D20240315, D20240315 + 3650).map((t) => t.label)).toEqual(['2026', '2028', '2030', '2032', '2034']);
  });
});

import { tableFromDelimited } from '../src/io/delimited';

describe('opening dated data', () => {
  it('makes a date X axis from a column of dates', () => {
    const t = tableFromDelimited('Sampled,Count\n2024-03-15,4\n2024-03-16,7\n', 'Counts')!;
    expect(t.kind).toBe('xy');
    expect(t.xDate).toBe('date');
    expect(t.x).toEqual([19797, 19798]);
    expect(t.datasets[0].values).toEqual([[4], [7]]);
  });
  it('reads spreadsheet serial dates under a Date heading', () => {
    // 45366 is 15 March 2024 in the 1900 date system.
    const t = tableFromDelimited('Date,Count\n45366,4\n45366.5,7\n', 'Counts')!;
    expect(t.xDate).toBe('datetime');
    expect(t.x).toEqual([19797, 19797.5]);
  });
  it('leaves a Time column of hours as numbers', () => {
    const t = tableFromDelimited('Time,OD\n0,0.1\n2,0.3\n', 'Growth')!;
    expect(t.xDate).toBeUndefined();
    expect(t.x).toEqual([0, 2]);
  });
});
