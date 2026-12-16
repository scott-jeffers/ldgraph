/**
 * Comparing linear regression lines (analysis of covariance): first whether the slopes
 * are equal, then, if they could be, whether the lines share one intercept (elevation).
 * Zar, Biostatistical Analysis, 5th ed. (2010), chapter 18.
 */
import { fUpper } from './distributions';
import { ols } from './linalg';

export interface SlopeComparison {
  slopes: { F: number; dfn: number; dfd: number; p: number };
  /** Tested only when the slopes are not significantly different. */
  intercepts?: { F: number; dfn: number; dfd: number; p: number };
  pooledSlope: number;
}

export function compareRegressions(sets: [number, number][][]): SlopeComparison {
  const D = sets.length;
  if (D < 2) throw new Error('Comparing regression lines needs at least two data sets.');
  if (sets.some((s) => s.length < 3)) throw new Error('Each data set needs at least three points to compare lines.');
  const pts = sets.flatMap((s, d) => s.map(([x, y]) => ({ d, x, y })));
  const N = pts.length;
  const y = pts.map((p) => p.y);
  const dummies = (d: number) => Array.from({ length: D - 1 }, (_, k) => (d === k + 1 ? 1 : 0));
  // Separate lines: intercept and slope for each data set.
  const sep = ols(
    pts.map((p) => [1, p.x, ...dummies(p.d), ...dummies(p.d).map((v) => v * p.x)]),
    y,
  );
  // Parallel lines: one slope, separate intercepts.
  const par = ols(
    pts.map((p) => [1, p.x, ...dummies(p.d)]),
    y,
  );
  // One line for all.
  const one = ols(
    pts.map((p) => [1, p.x]),
    y,
  );
  const dfSep = N - 2 * D;
  const Fs = (par.sse - sep.sse) / (D - 1) / (sep.sse / dfSep);
  const out: SlopeComparison = { slopes: { F: Fs, dfn: D - 1, dfd: dfSep, p: fUpper(Fs, D - 1, dfSep) }, pooledSlope: par.beta[1] };
  if (out.slopes.p >= 0.05) {
    const dfPar = N - D - 1;
    const Fi = (one.sse - par.sse) / (D - 1) / (par.sse / dfPar);
    out.intercepts = { F: Fi, dfn: D - 1, dfd: dfPar, p: fUpper(Fi, D - 1, dfPar) };
  }
  return out;
}
