/**
 * Ordinary two-way ANOVA for a Grouped table: rows are one factor, columns the other,
 * subcolumns replicates. Unbalanced designs use Type III sums of squares (effect coding),
 * as Prism does. With a single value per cell the interaction can't be tested and is
 * left out of the model.
 */
import { fUpper, ptukey, tTwoTailed, qt } from './distributions';
import { ols } from './linalg';

export interface Anova2Term {
  name: 'Interaction' | 'Row Factor' | 'Column Factor' | 'Residual';
  ss: number;
  df: number;
  ms: number;
  F: number;
  p: number;
  /** Percent of total variation. */
  pctTotal: number;
}

export interface CellComparison {
  row: number;
  a: number;
  b: number;
  diff: number;
  ciLow: number;
  ciHigh: number;
  p: number;
  se: number;
  stat: number;
}

export interface Anova2Result {
  terms: Anova2Term[];
  interactionTested: boolean;
  dfResidual: number;
  msResidual: number;
  ssTotal: number;
  cellMeans: number[][];
  cellN: number[][];
  comparisons: CellComparison[];
  /** "Šídák" for two columns, "Tukey" for more. */
  method: 'Šídák' | 'Tukey';
}

/** cells[row][col] = replicate values. */
export function twoWayAnova(cells: number[][][], confidence = 0.95): Anova2Result {
  const R = cells.length;
  const C = cells[0]?.length ?? 0;
  if (R < 2 || C < 2) throw new Error('Two-way ANOVA needs at least two rows and two columns with data.');
  const cellN = cells.map((r) => r.map((c) => c.length));
  if (cellN.some((r) => r.some((n) => n === 0))) throw new Error('Every row and column combination needs at least one value.');
  const interactionTested = cellN.some((r) => r.some((n) => n > 1));
  const y: number[] = [];
  const rowOf: number[] = [];
  const colOf: number[] = [];
  cells.forEach((r, i) => r.forEach((c, j) => c.forEach((v) => (y.push(v), rowOf.push(i), colOf.push(j)))));
  const N = y.length;
  const eff = (level: number, k: number, L: number) => (level === k ? 1 : level === L - 1 ? -1 : 0);
  const rowCols = (i: number) => Array.from({ length: R - 1 }, (_, k) => eff(rowOf[i], k, R));
  const colCols = (i: number) => Array.from({ length: C - 1 }, (_, k) => eff(colOf[i], k, C));
  const intCols = (i: number) => {
    const a = rowCols(i);
    const b = colCols(i);
    return a.flatMap((x) => b.map((z) => x * z));
  };
  const design = (row: boolean, col: boolean, inter: boolean) =>
    y.map((_, i) => [1, ...(row ? rowCols(i) : []), ...(col ? colCols(i) : []), ...(inter ? intCols(i) : [])]);
  const full = ols(design(true, true, interactionTested), y);
  const mean = y.reduce((a, b) => a + b, 0) / N;
  const ssTotal = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const dfRes = N - (1 + (R - 1) + (C - 1) + (interactionTested ? (R - 1) * (C - 1) : 0));
  if (dfRes < 1) throw new Error('Not enough values to estimate the residual variation.');
  const msRes = full.sse / dfRes;
  const term = (name: Anova2Term['name'], sse: number, df: number): Anova2Term => {
    const ss = sse - full.sse;
    const F = ss / df / msRes;
    return { name, ss, df, ms: ss / df, F, p: fUpper(F, df, dfRes), pctTotal: (100 * ss) / ssTotal };
  };
  const terms: Anova2Term[] = [];
  if (interactionTested) terms.push(term('Interaction', ols(design(true, true, false), y).sse, (R - 1) * (C - 1)));
  terms.push(term('Row Factor', ols(design(false, true, interactionTested), y).sse, R - 1));
  terms.push(term('Column Factor', ols(design(true, false, interactionTested), y).sse, C - 1));
  terms.push({ name: 'Residual', ss: full.sse, df: dfRes, ms: msRes, F: NaN, p: NaN, pctTotal: NaN });

  const cellMeans = cells.map((r) => r.map((c) => c.reduce((a, b) => a + b, 0) / c.length));
  // Compare columns within each row, using the pooled residual variance.
  const comparisons: CellComparison[] = [];
  const method = C === 2 ? 'Šídák' : 'Tukey';
  const m = R; // Šídák family: one comparison per row
  for (let i = 0; i < R; i++)
    for (let a = 0; a < C; a++)
      for (let b = a + 1; b < C; b++) {
        const diff = cellMeans[i][a] - cellMeans[i][b];
        const se = Math.sqrt(msRes * (1 / cellN[i][a] + 1 / cellN[i][b]));
        if (method === 'Šídák') {
          const t = diff / se;
          const raw = tTwoTailed(t, dfRes);
          const p = 1 - (1 - raw) ** m;
          const alphaEach = 1 - confidence ** (1 / m);
          const tc = qt(1 - alphaEach / 2, dfRes);
          comparisons.push({ row: i, a, b, diff, se, stat: t, p: Math.min(1, p), ciLow: diff - tc * se, ciHigh: diff + tc * se });
        } else {
          const q = (Math.abs(diff) / se) * Math.SQRT2;
          const p = 1 - ptukey(q, C, dfRes);
          comparisons.push({ row: i, a, b, diff, se, stat: q, p: Math.max(0, p), ciLow: NaN, ciHigh: NaN });
        }
      }
  return { terms, interactionTested, dfResidual: dfRes, msResidual: msRes, ssTotal, cellMeans, cellN, comparisons, method };
}
