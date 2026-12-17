/**
 * Equivalence by two one-sided t tests (TOST). Schuirmann DJ (1987), A comparison of the two
 * one-sided tests procedure and the power approach for assessing the equivalence of average
 * bioavailability. J Pharmacokinet Biopharm 15:657-680. The difference is B minus A, as in
 * the t test, and the means are called equivalent when the 90% CI of the difference lies
 * inside the bounds (both one-sided tests significant at 5%). Checked against statsmodels'
 * ttost_ind and ttost_paired.
 */
import { pt } from './distributions';
import { tTest, type TTestKind } from './ttest';

export interface TostResult {
  kind: TTestKind;
  diff: number;
  se: number;
  df: number;
  low: number;
  high: number;
  /** Test that the difference is above the lower bound. */
  tLow: number;
  pLow: number;
  /** Test that the difference is below the upper bound. */
  tHigh: number;
  pHigh: number;
  /** The larger of the two one-sided P values. */
  p: number;
  /** 90% CI of the difference (1 − 2α). */
  ci: [number, number];
  equivalent: boolean;
  meanA: number;
  meanB: number;
  nA: number;
  nB: number;
}

export function tost(
  a: ReadonlyArray<number | null>,
  b: ReadonlyArray<number | null>,
  low: number,
  high: number,
  kind: TTestKind = 'unpaired',
  alpha = 0.05,
): TostResult {
  if (!(Number.isFinite(low) && Number.isFinite(high)) || !(low < high)) throw new Error('Enter equivalence bounds with the lower bound below the upper bound.');
  const r = tTest(a, b, kind, 1 - 2 * alpha);
  const se = r.diffSE;
  const tLow = (r.diff - low) / se;
  const tHigh = (r.diff - high) / se;
  const pLow = 1 - pt(tLow, r.df);
  const pHigh = pt(tHigh, r.df);
  const p = Math.max(pLow, pHigh);
  return {
    kind,
    diff: r.diff,
    se,
    df: r.df,
    low,
    high,
    tLow,
    pLow,
    tHigh,
    pHigh,
    p,
    ci: [r.ciLow, r.ciHigh],
    equivalent: p < alpha,
    meanA: r.meanA,
    meanB: r.meanB,
    nA: r.nA,
    nB: r.nB,
  };
}
