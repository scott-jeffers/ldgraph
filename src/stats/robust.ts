/**
 * Robust curve fitting and outlier removal.
 *
 * Robust fit: minimizes Σ ln(1 + (rᵢ/s)²) (a Lorentzian, or Cauchy, loss) by iteratively
 * reweighted least squares with weights 1/(1 + (rᵢ/s)²) (Holland & Welsch 1977). The scale s is
 * the robust standard deviation of the residuals (RSDR) unless given.
 *
 * ROUT (Motulsky & Brown 2006, "Detecting outliers when fitting data with nonlinear regression",
 * BMC Bioinformatics 7:123): fit robustly, then test the 30% of points with the largest residuals
 * with a false discovery rate approach at level Q; flagged points are removed and the remaining
 * data are fitted by ordinary (or weighted) least squares.
 */
import { tTwoTailed } from './distributions';
import { fitWith, type FitOptions, type FitResult, type Model } from './nonlinear';

/** Robust SD of residuals: the 68.27th percentile of |r|, times N/(N − K). */
export function rsdr(resid: readonly number[], k: number): number {
  const a = resid.map(Math.abs).sort((x, y) => x - y);
  const n = a.length;
  const pos = 0.6827 * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(n - 1, lo + 1);
  const p68 = a[lo] + (pos - lo) * (a[hi] - a[lo]);
  return (p68 * n) / Math.max(1, n - k);
}

export interface RobustFit {
  fit: FitResult;
  scale: number;
  /** Final robust weights of the points. */
  weights: number[];
}

export function robustFit(m: Model, xs: number[], ys: number[], opts: FitOptions & { scale?: number } = {}): RobustFit {
  let fit = fitWith(m, xs, ys, opts);
  const k = fit.fixed.filter((f) => !f).length;
  let scale = NaN;
  let weights = xs.map(() => 1);
  for (let it = 0; it < 200; it++) {
    const r = xs.map((x, i) => ys[i] - fit.f(x, fit.params));
    scale = opts.scale ?? rsdr(r, k);
    if (!(scale > 0)) break;
    weights = r.map((v) => 1 / (1 + (v / scale) ** 2));
    const next = fitWith(m, xs, ys, { ...opts, init: fit.params, pointW: weights });
    const change = Math.max(...next.params.map((v, j) => Math.abs(v - fit.params[j]) / (Math.abs(fit.params[j]) + 1e-12)));
    fit = next;
    if (change < 1e-11) break;
  }
  return { fit, scale, weights };
}

export interface RoutResult {
  /** Least squares fit of the points that were kept. */
  fit: FitResult;
  outliers: number[];
  kept: number[];
  robust: RobustFit;
}

/** ROUT outlier removal at false discovery rate Q (a fraction, e.g. 0.01). */
export function routFit(m: Model, xs: number[], ys: number[], Q = 0.01, opts: FitOptions = {}): RoutResult {
  const robust = robustFit(m, xs, ys, opts);
  const n = xs.length;
  const k = robust.fit.fixed.filter((f) => !f).length;
  const r = xs.map((x, i) => ys[i] - robust.fit.f(x, robust.fit.params));
  const s = rsdr(r, k);
  const order = r.map((v, i) => [Math.abs(v), i] as const).sort((a, b) => a[0] - b[0]);
  const outliers: number[] = [];
  if (s > 0) {
    const first = Math.ceil(0.7 * n);
    for (let i = first; i <= n; i++) {
      const [abs] = order[i - 1];
      const p = tTwoTailed(abs / s, n - k);
      const alpha = (Q * (n - (i - 1))) / n;
      if (p < alpha) {
        for (let j = i; j <= n; j++) outliers.push(order[j - 1][1]);
        break;
      }
    }
  }
  outliers.sort((a, b) => a - b);
  const kept = xs.map((_, i) => i).filter((i) => !outliers.includes(i));
  const fit = outliers.length ? fitWith(m, kept.map((i) => xs[i]), kept.map((i) => ys[i]), opts) : fitWith(m, xs, ys, opts);
  return { fit, outliers, kept, robust };
}
