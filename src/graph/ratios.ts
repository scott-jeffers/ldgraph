/**
 * The rows of a ratio forest plot: odds ratios or relative risks from a Contingency table,
 * hazard ratios from a Survival table, each with its 95% confidence interval, against a
 * reference line at 1.
 *
 * The numbers come from the same functions the analyses use, so a forest plot of a 2×2
 * table shows exactly the odds ratio and relative risk on the contingency results, and a
 * forest plot of two survival groups the Mantel-Haenszel hazard ratio on the survival
 * results. With more rows or groups, each is compared with the last one, which is the
 * reference, as in the two-group results (first relative to second).
 *
 * - Odds ratio: Woolf's logit interval; relative risk: Katz's log interval (riskMeasures).
 * - Hazard ratio: Mantel-Haenszel, with the interval from the log-rank variance (hazardRatio).
 */
import type { DataTable } from '../model/types';
import { riskMeasures } from '../stats/contingency';
import { hazardRatio, type Subject } from '../stats/survival';

export interface RatioRow {
  /** Index of the row (Contingency) or data set (Survival) this ratio is for. */
  i: number;
  title: string;
  est: number;
  lo: number;
  hi: number;
}

export type RatioKind = 'or' | 'rr' | 'hr';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The ratio a table's forest plot shows. */
export function ratioKind(t: DataTable, wanted?: 'or' | 'rr'): RatioKind {
  return t.kind === 'survival' ? 'hr' : (wanted ?? 'or');
}

export function ratioRows(t: DataTable, wanted?: 'or' | 'rr'): { kind: RatioKind; reference: string; rows: RatioRow[] } {
  const kind = ratioKind(t, wanted);
  if (t.kind === 'survival') {
    const groups: Subject[][] = t.datasets.map((d) =>
      d.values.flatMap((row, r) => {
        const v = row[0];
        const x = t.x[r];
        return isNum(x) && (v === 0 || v === 1) ? [{ time: x, event: v === 1 }] : [];
      }),
    );
    const ref = groups.length - 1;
    const rows: RatioRow[] = [];
    if (ref >= 1 && groups[ref].length)
      groups.slice(0, ref).forEach((g, i) => {
        if (!g.length) return;
        const h = hazardRatio(g, groups[ref]);
        if ([h.mantelHaenszel, h.ciLow, h.ciHigh].every((v) => isNum(v) && v > 0))
          rows.push({ i, title: t.datasets[i].title, est: h.mantelHaenszel, lo: h.ciLow, hi: h.ciHigh });
      });
    return { kind, reference: t.datasets[ref]?.title ?? '', rows };
  }
  // Contingency: rows are groups; the first column is the outcome of interest, the rest are not.
  const n = Math.max(0, ...t.datasets.map((d) => d.values.length), t.rowTitles?.length ?? 0);
  const counts = Array.from({ length: n }, (_, r) => {
    const cells = t.datasets.map((d) => d.values[r]?.[0]);
    const yes = cells[0];
    const no = cells.slice(1).filter(isNum).reduce((a, b) => a + b, 0);
    return isNum(yes) ? [yes, no] : null;
  });
  const filled = counts.map((c, r) => (c ? r : -1)).filter((r) => r >= 0);
  const ref = filled[filled.length - 1];
  const title = (r: number) => t.rowTitles?.[r] || `Row ${r + 1}`;
  const rows: RatioRow[] = [];
  if (filled.length >= 2 && t.datasets.length >= 2)
    filled.slice(0, -1).forEach((r) => {
      const m = riskMeasures([counts[r]!, counts[ref]!]);
      const [est, [lo, hi]] = kind === 'rr' ? [m.relativeRisk, m.rrCI] : [m.oddsRatio, m.orCI];
      if ([est, lo, hi].every((v) => isNum(v) && v > 0)) rows.push({ i: r, title: title(r), est, lo, hi });
    });
  return { kind, reference: ref === undefined ? '' : title(ref), rows };
}
