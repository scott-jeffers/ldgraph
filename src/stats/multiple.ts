/** Multiple t tests, one per row of a Grouped table, with Holm-Šídák or false discovery rate control. */
import { tTest } from './ttest';

export interface RowTest {
  row: number;
  meanA: number;
  meanB: number;
  diff: number;
  t: number;
  df: number;
  p: number;
  /** Holm-Šídák adjusted P, or the q value under FDR. */
  adjusted: number;
  significant: boolean;
}

/** Holm-Šídák step-down adjusted P values. */
export function holmSidak(p: readonly number[]): number[] {
  const m = p.length;
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const adj = new Array<number>(m);
  let running = 0;
  order.forEach(([v, i], k) => {
    running = Math.max(running, 1 - (1 - v) ** (m - k));
    adj[i] = Math.min(1, running);
  });
  return adj;
}

/** Benjamini-Hochberg adjusted P values. */
export function benjaminiHochberg(p: readonly number[]): number[] {
  const m = p.length;
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const adj = new Array<number>(m);
  let running = 1;
  for (let k = m - 1; k >= 0; k--) {
    const [v, i] = order[k];
    running = Math.min(running, (v * m) / (k + 1));
    adj[i] = Math.min(1, running);
  }
  return adj;
}

/**
 * Two-stage step-up method of Benjamini, Krieger and Yekutieli (2006), non-iterated,
 * returning q values the way statsmodels does.
 */
export function twoStageBKY(p: readonly number[], Q: number): { q: number[]; discovery: boolean[] } {
  const m = p.length;
  const fact = 1 + Q;
  const qPrime = Q / fact;
  const bh = benjaminiHochberg(p);
  const r1 = bh.filter((v) => v <= qPrime).length;
  if (r1 === 0 || r1 === m) {
    const q = bh.map((v) => Math.min(1, v * fact));
    return { q, discovery: bh.map((v) => v <= qPrime) };
  }
  const m0 = m - r1;
  const qStar = (qPrime * m) / m0;
  const q = bh.map((v) => Math.min(1, ((v * m0) / m) * fact));
  return { q, discovery: bh.map((v) => v <= qStar) };
}

export function multipleTTests(
  rows: readonly [readonly number[], readonly number[]][],
  opts: { welch?: boolean; correction?: 'holm-sidak' | 'fdr'; alpha?: number; Q?: number } = {},
): RowTest[] {
  const tests = rows.map(([a, b], row) => {
    const r = tTest(a, b, opts.welch ? 'welch' : 'unpaired');
    return { row, meanA: r.meanA, meanB: r.meanB, diff: r.diff, t: r.t, df: r.df, p: r.p };
  });
  const ps = tests.map((t) => t.p);
  if (opts.correction === 'fdr') {
    const { q, discovery } = twoStageBKY(ps, opts.Q ?? 0.01);
    return tests.map((t, i) => ({ ...t, adjusted: q[i], significant: discovery[i] }));
  }
  const adj = holmSidak(ps);
  return tests.map((t, i) => ({ ...t, adjusted: adj[i], significant: adj[i] < (opts.alpha ?? 0.05) }));
}

/** Bonferroni adjusted P values: P × m, capped at 1. */
export function bonferroni(p: readonly number[]): number[] {
  return p.map((v) => Math.min(1, v * p.length));
}

/** Šídák adjusted P values: 1 − (1 − P)^m. */
export function sidak(p: readonly number[]): number[] {
  return p.map((v) => Math.min(1, 1 - (1 - v) ** p.length));
}

/** Holm (1979) step-down Bonferroni adjusted P values. */
export function holm(p: readonly number[]): number[] {
  const m = p.length;
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const adj = new Array<number>(m);
  let running = 0;
  order.forEach(([v, i], k) => {
    running = Math.max(running, (m - k) * v);
    adj[i] = Math.min(1, running);
  });
  return adj;
}
