// "Send to table": put a fitted curve into a plain XY data table, so it can be graphed,
// restyled and analysed like any other data instead of opening a graph per value.
import type { DataTable } from '../model/types';
import { newTable } from '../model/factory';
import { withoutExcluded } from '../model/edit';
import { label, type Curve } from './output';

function ys(t: DataTable, ds: number, row: number): number | null {
  const v = t.datasets[ds]?.values[row] ?? [];
  // Summary formats keep the mean first; replicates are averaged.
  const nums = (t.yFormat && t.yFormat !== 'replicates' ? v.slice(0, 1) : v).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function at(c: Curve, x: number): number | null {
  if (c.logX && x <= 0) return null;
  const y = c.f(c.logX ? Math.log10(x) : x);
  return Number.isFinite(y) ? y : null;
}

/**
 * The curves at the table's own X values, with residuals (mean Y minus the curve), or as a
 * smooth curve of `points` X values spread over the data's range (log-spaced for log-X fits).
 */
export function curveTable(t: DataTable, curves: Curve[], name: string, opts: { points?: number } = {}): DataTable | null {
  const clean = withoutExcluded(t);
  const rows = clean.x.map((x, i) => ({ x, i })).filter((r): r is { x: number; i: number } => typeof r.x === 'number' && Number.isFinite(r.x));
  if (!curves.length || !rows.length) return null;
  const smooth = opts.points && opts.points > 1;
  let xs: number[];
  if (smooth) {
    const lo = Math.min(...rows.map((r) => r.x));
    const hi = Math.max(...rows.map((r) => r.x));
    const log = curves.some((c) => c.logX) && lo > 0;
    const n = opts.points!;
    xs = Array.from({ length: n }, (_, k) => {
      const f = k / (n - 1);
      return log ? 10 ** (Math.log10(lo) + f * (Math.log10(hi) - Math.log10(lo))) : lo + f * (hi - lo);
    });
  } else {
    xs = rows.map((r) => r.x);
  }
  const sets = curves.flatMap((c) => (smooth ? [{ c, resid: false }] : [{ c, resid: false }, { c, resid: true }]));
  const out = newTable('xy', name, { datasets: sets.length, rows: xs.length, replicates: 1 });
  out.xTitle = t.xTitle;
  out.x = xs.map((x) => +x.toPrecision(10));
  sets.forEach(({ c, resid }, k) => {
    const ds = out.datasets[k];
    const who = label(t, c.datasetIndex);
    ds.title = resid ? `Residuals: ${who}` : `Fit: ${who}`;
    ds.values = xs.map((x, r) => {
      const fy = at(c, x);
      if (!resid) return [fy === null ? null : +fy.toPrecision(10)];
      const y = ys(clean, c.datasetIndex, rows[r].i);
      return [fy === null || y === null ? null : +(y - fy).toPrecision(10)];
    });
  });
  return out;
}
