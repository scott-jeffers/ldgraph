/**
 * Three-way ANOVA with Type III sums of squares: effect (sum-to-zero) coding, each term's
 * SS is the rise in residual SS when its columns are dropped from the full model
 * (Maxwell & Delaney 2004, ch. 8; Searle, Linear Models for Unbalanced Data, 1987).
 * Handles unequal cell sizes; every cell needs at least one value.
 */
import { fUpper } from './distributions';
import { ols } from './linalg';

export interface Anova3Term {
  name: string;
  ss: number;
  df: number;
  ms: number;
  F?: number;
  p?: number;
}

/** cells[a][b][c] = values. */
export function threeWayAnova(cells: number[][][][], names: [string, string, string] = ['A', 'B', 'C']): { terms: Anova3Term[]; ssTotal: number; n: number } {
  const A = cells.length;
  const B = cells[0]?.length ?? 0;
  const C = cells[0]?.[0]?.length ?? 0;
  if (A < 2 || B < 2 || C < 2) throw new Error('Three-way ANOVA needs at least two levels of each factor.');
  const obs: { a: number; b: number; c: number; y: number }[] = [];
  for (let a = 0; a < A; a++)
    for (let b = 0; b < B; b++)
      for (let c = 0; c < C; c++) {
        if (!cells[a][b][c]?.length) throw new Error('Every combination of the three factors needs at least one value.');
        for (const y of cells[a][b][c]) obs.push({ a, b, c, y });
      }
  const N = obs.length;
  if (N <= A * B * C) throw new Error('Three-way ANOVA needs more than one value in at least some cells to estimate the error.');
  const eff = (level: number, k: number) => Array.from({ length: k - 1 }, (_, j) => (level === j ? 1 : level === k - 1 ? -1 : 0));
  const outer = (u: number[], v: number[]) => u.flatMap((x) => v.map((y) => x * y));
  const blocks = (o: (typeof obs)[number]) => {
    const ea = eff(o.a, A);
    const eb = eff(o.b, B);
    const ec = eff(o.c, C);
    return [ea, eb, ec, outer(ea, eb), outer(ea, ec), outer(eb, ec), outer(outer(ea, eb), ec)];
  };
  const y = obs.map((o) => o.y);
  const rowsFor = (skip: number) => obs.map((o) => [1, ...blocks(o).flatMap((bl, i) => (i === skip ? [] : bl))]);
  const full = ols(rowsFor(-1), y).sse;
  const [na, nb, nc] = names;
  const termNames = [na, nb, nc, `${na} × ${nb}`, `${na} × ${nc}`, `${nb} × ${nc}`, `${na} × ${nb} × ${nc}`];
  const dfs = [A - 1, B - 1, C - 1, (A - 1) * (B - 1), (A - 1) * (C - 1), (B - 1) * (C - 1), (A - 1) * (B - 1) * (C - 1)];
  const dfE = N - A * B * C;
  const msE = full / dfE;
  const terms: Anova3Term[] = termNames.map((name, i) => {
    const ss = ols(rowsFor(i), y).sse - full;
    const F = ss / dfs[i] / msE;
    return { name, ss, df: dfs[i], ms: ss / dfs[i], F, p: fUpper(F, dfs[i], dfE) };
  });
  terms.push({ name: 'Residual', ss: full, df: dfE, ms: msE });
  const my = y.reduce((s, v) => s + v, 0) / N;
  return { terms, ssTotal: y.reduce((s, v) => s + (v - my) ** 2, 0), n: N };
}
