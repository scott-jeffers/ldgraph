import { mean } from './descriptive';
import { fUpper, qt, tTwoTailed } from './distributions';

export interface LinearRegressionResult {
  n: number;
  slope: number;
  slopeSE: number;
  slopeCI: [number, number];
  intercept: number;
  interceptSE: number;
  interceptCI: [number, number];
  xIntercept: number;
  rSquared: number;
  syx: number;
  F: number;
  dfn: number;
  dfd: number;
  p: number;
  xMean: number;
  sxx: number;
}

/** Ordinary least-squares straight line. Each replicate Y counts as its own point. */
export function linearRegression(points: ReadonlyArray<[number, number]>, confidence = 0.95): LinearRegressionResult {
  const n = points.length;
  if (n < 3) throw new Error('Linear regression needs at least three points.');
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx === 0) throw new Error('All X values are the same, so no line can be fit.');
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const r = ys[i] - (intercept + slope * xs[i]);
    sse += r * r;
  }
  const df = n - 2;
  const syx = Math.sqrt(sse / df);
  const slopeSE = syx / Math.sqrt(sxx);
  const interceptSE = syx * Math.sqrt(1 / n + (mx * mx) / sxx);
  const tc = qt(1 - (1 - confidence) / 2, df);
  const ssr = syy - sse;
  const F = ssr / (sse / df);
  return {
    n,
    slope,
    slopeSE,
    slopeCI: [slope - tc * slopeSE, slope + tc * slopeSE],
    intercept,
    interceptSE,
    interceptCI: [intercept - tc * interceptSE, intercept + tc * interceptSE],
    xIntercept: -intercept / slope,
    rSquared: ssr / syy,
    syx,
    F,
    dfn: 1,
    dfd: df,
    p: sse === 0 ? 0 : fUpper(F, 1, df),
    xMean: mx,
    sxx,
  };
}

/** Half-width of the confidence band for the fitted line at x. */
export function regressionBand(r: LinearRegressionResult, x: number, confidence = 0.95): number {
  const tc = qt(1 - (1 - confidence) / 2, r.dfd);
  return tc * r.syx * Math.sqrt(1 / r.n + ((x - r.xMean) * (x - r.xMean)) / r.sxx);
}

export { tTwoTailed };
