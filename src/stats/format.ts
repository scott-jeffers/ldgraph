/** P value and number formatting that matches what bench scientists expect to read. */

export function formatP(p: number): string {
  if (!Number.isFinite(p)) return '—';
  if (p < 0.0001) return '<0.0001';
  if (p >= 0.9999) return '>0.9999';
  return p.toFixed(4);
}

/** Asterisk summary, with the thresholds common in biology journals: ns, *, **, ***, ****. */
export function pStars(p: number): string {
  if (!Number.isFinite(p)) return '';
  if (p < 0.0001) return '****';
  if (p < 0.001) return '***';
  if (p < 0.01) return '**';
  if (p < 0.05) return '*';
  return 'ns';
}

export function fmt(x: number, digits = 4): string {
  if (x === null || x === undefined || Number.isNaN(x)) return '—';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1e6 || ax < 1e-4) return x.toExponential(digits - 1).replace('-', '−');
  // significant digits but never fewer than needed for integers
  const s = Number(x.toPrecision(Math.max(digits, Math.ceil(Math.log10(ax + 1)))));
  return s.toString().replace('-', '−');
}

export function fmtDf(df: number): string {
  return Number.isInteger(df) ? String(df) : df.toFixed(2);
}
