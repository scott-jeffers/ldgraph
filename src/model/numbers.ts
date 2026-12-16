/**
 * Reading numbers people type or paste. Thousands separators are dropped, the Unicode
 * minus works, and where the browser's language writes decimals with a comma (2,5),
 * a comma is read as the decimal point.
 */

/** Whether this browser's language writes one and a half as 1,5. */
export function localeDecimalComma(lang = typeof navigator !== 'undefined' ? navigator.language : 'en'): boolean {
  try {
    return (1.5).toLocaleString(lang).includes(',');
  } catch {
    return false;
  }
}

const COMMA = localeDecimalComma();

/** A number from text, or null for blank, or NaN when it isn't a number. */
export function parseNumber(s: string, decimalComma = COMMA): number | null {
  let t = s.trim().replace(/[−–]/g, '-').replace(/[\s  ']/g, '');
  if (t === '') return null;
  if (decimalComma) {
    // 1.234,5 or 1 234,5 → 1234.5; a lone comma is the decimal point.
    if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
    if (/^[-+]?\d*,\d+([eE][-+]?\d+)?$/.test(t) || /^[-+]?\d+,$/.test(t)) t = t.replace(',', '.');
  } else {
    // 1,234.5 → 1234.5. A comma not followed by exactly three digits isn't a thousands
    // separator, so 2,5 is still read as two and a half: nothing else could be meant.
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?([eE][-+]?\d+)?$/.test(t)) t = t.replace(/,/g, '');
    else if (/^[-+]?\d+,\d{1,2}$|^[-+]?\d+,\d{4,}$/.test(t)) t = t.replace(',', '.');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
