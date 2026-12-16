/** How axis tick numbers are written. */
export type NumFormat = 'auto' | 'thousands' | 'sci';

const SUPER: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Decimals that tell ticks `step` apart. */
export function stepDecimals(step: number) {
  return Math.min(6, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
}

/**
 * A tick label. Ticks `step` apart get just enough decimals to tell them apart.
 * 'thousands' adds separators (12,500); 'sci' writes 1.25×10⁴. Minus signs are true minus signs.
 */
export function formatTick(v: number, step: number, fmt: NumFormat = 'auto'): string {
  let s: string;
  if (fmt === 'sci' && v !== 0) {
    const e = Math.floor(Math.log10(Math.abs(v)) + 1e-9);
    const m = v / 10 ** e;
    // Mantissa decimals: enough to separate neighbouring ticks at this exponent.
    const d = Math.min(4, Math.max(0, -Math.floor(Math.log10(step / 10 ** e) + 1e-9)));
    // Each tick has its own exponent, so trailing zeros carry no information.
    const ms = m.toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    s = `${ms}×10${String(e).replace(/./g, (c) => SUPER[c] ?? c)}`;
    if (e === 0) s = ms;
  } else if (fmt === 'thousands') {
    const d = stepDecimals(step);
    s = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  } else {
    s = v.toFixed(stepDecimals(step));
  }
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace('-', '−');
}
