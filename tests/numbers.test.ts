import { describe, expect, it } from 'vitest';
import { localeDecimalComma, parseNumber } from '../src/model/numbers';

describe('parseNumber', () => {
  it('reads plain numbers, blanks and junk', () => {
    expect(parseNumber('3.25', false)).toBe(3.25);
    expect(parseNumber('  ', false)).toBeNull();
    expect(parseNumber('−4', false)).toBe(-4);
    expect(parseNumber('1e-3', false)).toBe(0.001);
    expect(parseNumber('abc', false)).toBeNaN();
  });
  it('drops thousands separators', () => {
    expect(parseNumber('12,500', false)).toBe(12500);
    expect(parseNumber('1,234,567.5', false)).toBe(1234567.5);
    expect(parseNumber('12 500', false)).toBe(12500);
  });
  it('reads an unambiguous decimal comma anywhere', () => {
    expect(parseNumber('2,5', false)).toBe(2.5);
    expect(parseNumber('0,25', false)).toBe(0.25);
  });
  it('reads decimal commas in languages that use them', () => {
    expect(parseNumber('1,234', true)).toBe(1.234);
    expect(parseNumber('1.234,5', true)).toBe(1234.5);
    expect(parseNumber('-0,5', true)).toBe(-0.5);
    expect(parseNumber('3.5', true)).toBe(3.5);
  });
  it('knows which languages use a decimal comma', () => {
    expect(localeDecimalComma('de-DE')).toBe(true);
    expect(localeDecimalComma('en-US')).toBe(false);
  });
});
