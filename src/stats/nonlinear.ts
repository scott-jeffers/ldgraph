/**
 * Nonlinear regression by least squares (Levenberg-Marquardt), with the equations
 * bench scientists use most. Standard errors come from the covariance matrix
 * s²(JᵀJ)⁻¹, and confidence intervals are symmetrical (Wald) with n − p df.
 * Checked against SciPy's curve_fit.
 */
import { qt } from './distributions';
import { mean } from './descriptive';

export type ModelId =
  | 'line'
  | 'agonist4'
  | 'inhibitor4'
  | 'agonist3'
  | 'inhibitor3'
  | 'mm'
  | 'decay1'
  | 'assoc1'
  | 'growth'
  | 'gauss'
  | 'poly2'
  | 'fivePL'
  | 'decay2'
  | 'assoc2'
  | 'boltzmann'
  | 'hill'
  | 'totalbind'
  | 'power'
  | 'poly3'
  /** A user-defined equation, compiled from text (see expr.ts). */
  | 'custom';

export interface Model {
  id: ModelId;
  name: string;
  group: string;
  equation: string;
  params: string[];
  f: (x: number, p: readonly number[]) => number;
  guess: (x: number[], y: number[]) => number[];
  /** Equations written for log(dose) on X. */
  logX?: boolean;
  /** Values computed from the fitted parameters (e.g. EC50 from LogEC50). */
  derived?: (p: readonly number[], ci: [number, number][]) => { name: string; value: number; ci?: [number, number] }[];
}

const minmax = (v: number[]) => [Math.min(...v), Math.max(...v)];
/** X at which y is nearest the midpoint between the extremes. */
function xAtHalf(x: number[], y: number[]) {
  const [lo, hi] = minmax(y);
  const mid = (lo + hi) / 2;
  let best = 0;
  y.forEach((v, i) => Math.abs(v - mid) < Math.abs(y[best] - mid) && (best = i));
  return x[best];
}
function slopeSign(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y);
  let s = 0;
  x.forEach((v, i) => (s += (v - mx) * (y[i] - my)));
  return s >= 0 ? 1 : -1;
}

const dose4 = (x: number, p: readonly number[]) => p[0] + (p[1] - p[0]) / (1 + 10 ** ((p[2] - x) * p[3]));

export const MODELS: Model[] = [
  {
    id: 'inhibitor4',
    name: 'log(inhibitor) vs. response, variable slope (four parameters)',
    group: 'Dose-response, inhibition',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + 10^((LogIC50 − X) × HillSlope))',
    params: ['Bottom', 'Top', 'LogIC50', 'HillSlope'],
    f: dose4,
    logX: true,
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      return [lo, hi, xAtHalf(x, y), -1];
    },
    derived: (p, ci) => [{ name: 'IC50', value: 10 ** p[2], ci: [10 ** ci[2][0], 10 ** ci[2][1]] }],
  },
  {
    id: 'agonist4',
    name: 'log(agonist) vs. response, variable slope (four parameters)',
    group: 'Dose-response, stimulation',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + 10^((LogEC50 − X) × HillSlope))',
    params: ['Bottom', 'Top', 'LogEC50', 'HillSlope'],
    f: dose4,
    logX: true,
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      return [lo, hi, xAtHalf(x, y), 1];
    },
    derived: (p, ci) => [{ name: 'EC50', value: 10 ** p[2], ci: [10 ** ci[2][0], 10 ** ci[2][1]] }],
  },
  {
    id: 'inhibitor3',
    name: 'log(inhibitor) vs. response (three parameters, Hill slope −1)',
    group: 'Dose-response, inhibition',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + 10^(X − LogIC50))',
    params: ['Bottom', 'Top', 'LogIC50'],
    f: (x, p) => p[0] + (p[1] - p[0]) / (1 + 10 ** (x - p[2])),
    logX: true,
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      return [lo, hi, xAtHalf(x, y)];
    },
    derived: (p, ci) => [{ name: 'IC50', value: 10 ** p[2], ci: [10 ** ci[2][0], 10 ** ci[2][1]] }],
  },
  {
    id: 'agonist3',
    name: 'log(agonist) vs. response (three parameters, Hill slope 1)',
    group: 'Dose-response, stimulation',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + 10^(LogEC50 − X))',
    params: ['Bottom', 'Top', 'LogEC50'],
    f: (x, p) => p[0] + (p[1] - p[0]) / (1 + 10 ** (p[2] - x)),
    logX: true,
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      return [lo, hi, xAtHalf(x, y)];
    },
    derived: (p, ci) => [{ name: 'EC50', value: 10 ** p[2], ci: [10 ** ci[2][0], 10 ** ci[2][1]] }],
  },
  {
    id: 'mm',
    name: 'Michaelis-Menten',
    group: 'Enzyme kinetics and binding',
    equation: 'Y = Vmax × X / (Km + X)',
    params: ['Vmax', 'Km'],
    f: (x, p) => (p[0] * x) / (p[1] + x),
    guess: (x, y) => {
      const hi = Math.max(...y);
      return [hi, xAtHalf(x, y) || mean(x)];
    },
  },
  {
    id: 'decay1',
    name: 'One phase decay',
    group: 'Exponential',
    equation: 'Y = (Y0 − Plateau) × exp(−K × X) + Plateau',
    params: ['Y0', 'Plateau', 'K'],
    f: (x, p) => (p[0] - p[1]) * Math.exp(-p[2] * x) + p[1],
    guess: (x, y) => {
      const i0 = x.indexOf(Math.min(...x));
      const i1 = x.indexOf(Math.max(...x));
      const span = Math.max(...x) - Math.min(...x) || 1;
      return [y[i0], y[i1], 3 / span];
    },
    derived: (p, ci) => [
      { name: 'Half-life', value: Math.LN2 / p[2], ci: recipCI(Math.LN2, ci[2]) },
      { name: 'Tau', value: 1 / p[2], ci: recipCI(1, ci[2]) },
      { name: 'Span', value: p[0] - p[1] },
    ],
  },
  {
    id: 'assoc1',
    name: 'One phase association',
    group: 'Exponential',
    equation: 'Y = Y0 + (Plateau − Y0) × (1 − exp(−K × X))',
    params: ['Y0', 'Plateau', 'K'],
    f: (x, p) => p[0] + (p[1] - p[0]) * (1 - Math.exp(-p[2] * x)),
    guess: (x, y) => {
      const i0 = x.indexOf(Math.min(...x));
      const i1 = x.indexOf(Math.max(...x));
      const span = Math.max(...x) - Math.min(...x) || 1;
      return [y[i0], y[i1], 3 / span];
    },
    derived: (p, ci) => [
      { name: 'Half-time', value: Math.LN2 / p[2], ci: recipCI(Math.LN2, ci[2]) },
      { name: 'Tau', value: 1 / p[2], ci: recipCI(1, ci[2]) },
      { name: 'Span', value: p[1] - p[0] },
    ],
  },
  {
    id: 'growth',
    name: 'Exponential growth',
    group: 'Exponential',
    equation: 'Y = Y0 × exp(K × X)',
    params: ['Y0', 'K'],
    f: (x, p) => p[0] * Math.exp(p[1] * x),
    guess: (x, y) => {
      // Straight line through log(Y) where Y > 0.
      const pts = x.map((v, i) => [v, y[i]] as const).filter(([, v]) => v > 0);
      if (pts.length < 2) return [mean(y) || 1, 0.1];
      const mx = mean(pts.map((p) => p[0]));
      const my = mean(pts.map((p) => Math.log(p[1])));
      let sxy = 0, sxx = 0;
      for (const [a, b] of pts) {
        sxy += (a - mx) * (Math.log(b) - my);
        sxx += (a - mx) ** 2;
      }
      const k = sxx ? sxy / sxx : 0.1;
      return [Math.exp(my - k * mx), k];
    },
    derived: (p, ci) => [{ name: 'Doubling time', value: Math.LN2 / p[1], ci: recipCI(Math.LN2, ci[1]) }],
  },
  {
    id: 'gauss',
    name: 'Gaussian',
    group: 'Other',
    equation: 'Y = Amplitude × exp(−0.5 × ((X − Mean) / SD)²)',
    params: ['Amplitude', 'Mean', 'SD'],
    f: (x, p) => p[0] * Math.exp(-0.5 * ((x - p[1]) / p[2]) ** 2),
    guess: (x, y) => {
      const hi = Math.max(...y);
      const m = x[y.indexOf(hi)];
      const [a, b] = minmax(x);
      return [hi, m, (b - a) / 6 || 1];
    },
  },
  {
    id: 'poly2',
    name: 'Second order polynomial (quadratic)',
    group: 'Other',
    equation: 'Y = B0 + B1 × X + B2 × X²',
    params: ['B0', 'B1', 'B2'],
    f: (x, p) => p[0] + p[1] * x + p[2] * x * x,
    guess: (x, y) => [mean(y), slopeSign(x, y), 0],
  },
  {
    id: 'fivePL',
    name: 'Asymmetric sigmoidal, five parameters (log X)',
    group: 'Dose-response, stimulation',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + 10^((LogXb − X) × HillSlope))^S, with LogXb = LogEC50 + (1/HillSlope) × log10(2^(1/S) − 1)',
    params: ['Bottom', 'Top', 'LogEC50', 'HillSlope', 'S'],
    f: (x, p) => {
      const logXb = p[2] + (1 / p[3]) * Math.log10(2 ** (1 / p[4]) - 1);
      return p[0] + (p[1] - p[0]) / (1 + 10 ** ((logXb - x) * p[3])) ** p[4];
    },
    logX: true,
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      return [lo, hi, xAtHalf(x, y), slopeSign(x, y), 1];
    },
    derived: (p, ci) => [{ name: 'EC50', value: 10 ** p[2], ci: [10 ** ci[2][0], 10 ** ci[2][1]] }],
  },
  {
    id: 'hill',
    name: 'Specific binding with Hill slope',
    group: 'Enzyme kinetics and binding',
    equation: 'Y = Bmax × X^h / (Kd^h + X^h)',
    params: ['Bmax', 'Kd', 'h'],
    f: (x, p) => (p[0] * Math.abs(x) ** p[2]) / (Math.abs(p[1]) ** p[2] + Math.abs(x) ** p[2]),
    guess: (x, y) => [Math.max(...y), xAtHalf(x, y) || mean(x), 1],
  },
  {
    id: 'totalbind',
    name: 'One site, total binding',
    group: 'Enzyme kinetics and binding',
    equation: 'Y = Bmax × X / (Kd + X) + NS × X',
    params: ['Bmax', 'Kd', 'NS'],
    f: (x, p) => (p[0] * x) / (p[1] + x) + p[2] * x,
    guess: (x, y) => [Math.max(...y), xAtHalf(x, y) || mean(x), 0],
  },
  {
    id: 'decay2',
    name: 'Two phase decay',
    group: 'Exponential',
    equation: 'Y = Plateau + SpanFast × exp(−KFast × X) + SpanSlow × exp(−KSlow × X), SpanFast = (Y0 − Plateau) × PercentFast / 100',
    params: ['Y0', 'Plateau', 'PercentFast', 'KFast', 'KSlow'],
    f: (x, p) => {
      const span = p[0] - p[1];
      return p[1] + span * (p[2] / 100) * Math.exp(-p[3] * x) + span * (1 - p[2] / 100) * Math.exp(-p[4] * x);
    },
    guess: (x, y) => {
      const i0 = x.indexOf(Math.min(...x));
      const i1 = x.indexOf(Math.max(...x));
      const span = Math.max(...x) - Math.min(...x) || 1;
      return [y[i0], y[i1], 50, 10 / span, 1 / span];
    },
    derived: (p) => [
      { name: 'Half-life (fast)', value: Math.LN2 / p[3] },
      { name: 'Half-life (slow)', value: Math.LN2 / p[4] },
    ],
  },
  {
    id: 'assoc2',
    name: 'Two phase association',
    group: 'Exponential',
    equation: 'Y = Y0 + SpanFast × (1 − exp(−KFast × X)) + SpanSlow × (1 − exp(−KSlow × X)), SpanFast = (Plateau − Y0) × PercentFast / 100',
    params: ['Y0', 'Plateau', 'PercentFast', 'KFast', 'KSlow'],
    f: (x, p) => {
      const span = p[1] - p[0];
      return p[0] + span * (p[2] / 100) * (1 - Math.exp(-p[3] * x)) + span * (1 - p[2] / 100) * (1 - Math.exp(-p[4] * x));
    },
    guess: (x, y) => {
      const i0 = x.indexOf(Math.min(...x));
      const i1 = x.indexOf(Math.max(...x));
      const span = Math.max(...x) - Math.min(...x) || 1;
      return [y[i0], y[i1], 50, 10 / span, 1 / span];
    },
    derived: (p) => [
      { name: 'Half-time (fast)', value: Math.LN2 / p[3] },
      { name: 'Half-time (slow)', value: Math.LN2 / p[4] },
    ],
  },
  {
    id: 'boltzmann',
    name: 'Boltzmann sigmoid',
    group: 'Other',
    equation: 'Y = Bottom + (Top − Bottom) / (1 + exp((V50 − X) / Slope))',
    params: ['Bottom', 'Top', 'V50', 'Slope'],
    f: (x, p) => p[0] + (p[1] - p[0]) / (1 + Math.exp((p[2] - x) / p[3])),
    guess: (x, y) => {
      const [lo, hi] = minmax(y);
      const [a, b] = minmax(x);
      return [lo, hi, xAtHalf(x, y), (slopeSign(x, y) * (b - a)) / 10 || 1];
    },
  },
  {
    id: 'power',
    name: 'Power series',
    group: 'Other',
    equation: 'Y = A × X^B',
    params: ['A', 'B'],
    f: (x, p) => p[0] * Math.abs(x) ** p[1],
    guess: (x, y) => {
      const pts = x.map((v, i) => [v, y[i]] as const).filter(([a, b]) => a > 0 && b > 0);
      if (pts.length < 2) return [mean(y) || 1, 1];
      const lx = pts.map((q) => Math.log(q[0]));
      const ly = pts.map((q) => Math.log(q[1]));
      const mx = mean(lx), my = mean(ly);
      let sxy = 0, sxx = 0;
      lx.forEach((v, i) => {
        sxy += (v - mx) * (ly[i] - my);
        sxx += (v - mx) ** 2;
      });
      const b = sxx ? sxy / sxx : 1;
      return [Math.exp(my - b * mx), b];
    },
  },
  {
    id: 'poly3',
    name: 'Third order polynomial (cubic)',
    group: 'Other',
    equation: 'Y = B0 + B1 × X + B2 × X² + B3 × X³',
    params: ['B0', 'B1', 'B2', 'B3'],
    f: (x, p) => p[0] + p[1] * x + p[2] * x * x + p[3] * x * x * x,
    guess: (x, y) => [mean(y), slopeSign(x, y), 0, 0],
  },
  {
    id: 'line',
    name: 'Straight line',
    group: 'Other',
    equation: 'Y = YIntercept + Slope × X',
    params: ['YIntercept', 'Slope'],
    f: (x, p) => p[0] + p[1] * x,
    guess: (_x, y) => [mean(y), 0],
  },
];

/** c / k over a CI of k; undefined when the CI includes zero, where the reciprocal is unbounded. */
function recipCI(c: number, [lo, hi]: [number, number]): [number, number] | undefined {
  return lo * hi > 0 ? [c / hi, c / lo] : undefined;
}

export function model(id: ModelId): Model {
  return MODELS.find((m) => m.id === id)!;
}

export interface FitResult {
  model: ModelId;
  params: number[];
  se: number[];
  ci: [number, number][];
  df: number;
  n: number;
  ss: number;
  rSquared: number;
  syx: number;
  derived: { name: string; value: number; ci?: [number, number] }[];
  converged: boolean;
  /** Parameters whose SE could not be computed: the fit is ambiguous. */
  ambiguous: boolean;
  /** Covariance matrix of the parameters (residual variance × (JᵀJ)⁻¹), or null when singular. */
  cov: number[][] | null;
  confidence: number;
  /** The curve's function (needed for user-defined equations). */
  f: Model['f'];
  /** Parameters held at a constant value rather than fitted. */
  fixed: boolean[];
  /** Weighting used: none, 1/Y or 1/Y². */
  weight: FitWeight;
}

export type FitWeight = 'none' | 'y' | 'y2';

export interface FitOptions {
  init?: number[];
  confidence?: number;
  /** Relative weights from the Y values: 1/|Y| or 1/Y² (Motulsky & Christopoulos 2004, ch. 14). */
  weight?: FitWeight;
  /** Constant values for parameters; undefined or NaN entries are fitted. */
  fixed?: (number | undefined)[];
  /** Extra per-point weights, multiplied into the weighting scheme (used by robust fitting). */
  pointW?: number[];
}

/** Point weights for a weighting scheme, from the Y values. */
export function pointWeights(ys: readonly number[], weight: FitWeight = 'none'): number[] {
  if (weight === 'none') return ys.map(() => 1);
  if (ys.some((y) => y === 0)) throw new Error('Weighting by 1/Y or 1/Y² needs every Y value to be non-zero.');
  return ys.map((y) => (weight === 'y' ? 1 / Math.abs(y) : 1 / (y * y)));
}

/** Solve A x = b for a small symmetric positive system (Gaussian elimination with partial pivoting). */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-300) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

function invert(A: number[][]): number[][] | null {
  const n = A.length;
  const out: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = new Array<number>(n).fill(0);
    e[j] = 1;
    const col = solve(A, e);
    if (!col) return null;
    out.push(col);
  }
  return out[0].map((_, i) => out.map((c) => c[i]));
}

function jacobian(f: Model['f'], x: number[], p: number[]): number[][] {
  return x.map((xi) =>
    p.map((pj, j) => {
      const h = 1e-7 * Math.max(Math.abs(pj), 1e-3);
      const up = p.slice();
      const dn = p.slice();
      up[j] = pj + h;
      dn[j] = pj - h;
      return (f(xi, up) - f(xi, dn)) / (2 * h);
    }),
  );
}

export function fitModel(id: ModelId, xs: number[], ys: number[], init?: number[], confidence = 0.95): FitResult {
  return fitWith(model(id), xs, ys, { init, confidence });
}

/**
 * Weighted least squares fit of any model, with optional constant parameters.
 * Minimizes Σ wᵢ(yᵢ − f(xᵢ))² by Levenberg-Marquardt (Marquardt 1963); the covariance is
 * s²(JᵀWJ)⁻¹ over the fitted parameters, with s² = weighted SS / (n − fitted parameters).
 */
export function fitWith(m: Model, xs: number[], ys: number[], opts: FitOptions = {}): FitResult {
  const confidence = opts.confidence ?? 0.95;
  const weight = opts.weight ?? 'none';
  const fixedVals = m.params.map((_, j) => opts.fixed?.[j]);
  const isFixed = fixedVals.map((v) => typeof v === 'number' && Number.isFinite(v));
  const free = m.params.map((_, j) => j).filter((j) => !isFixed[j]);
  const k = free.length;
  const n = xs.length;
  if (k === 0) throw new Error('Every parameter is held constant, so there is nothing to fit.');
  if (n <= k) throw new Error(`This model has ${k} parameters to fit, so it needs more than ${k} points.`);
  const w0 = pointWeights(ys, weight);
  const w = opts.pointW ? w0.map((v, i) => v * opts.pointW![i]) : w0;
  const sw = w.map(Math.sqrt);
  const start = opts.init ?? m.guess(xs, ys);
  const full = (q: readonly number[]) => {
    const p = fixedVals.map((v, j) => (isFixed[j] ? (v as number) : start[j]));
    free.forEach((j, i) => (p[j] = q[i]));
    return p;
  };
  const fq = (x: number, q: readonly number[]) => m.f(x, full(q));
  let q = free.map((j) => start[j]);
  const sse = (qq: number[]) => xs.reduce((s, x, i) => s + w[i] * (ys[i] - fq(x, qq)) ** 2, 0);
  let cur = sse(q);
  if (!Number.isFinite(cur)) throw new Error('The initial values give an undefined curve. Check the data.');
  const wJ = (qq: number[]) => jacobian(fq, xs, qq).map((row, i) => row.map((v) => v * sw[i]));
  let lambda = 1e-3;
  let converged = false;
  for (let it = 0; it < 2000; it++) {
    const J = wJ(q);
    const r = xs.map((x, i) => sw[i] * (ys[i] - fq(x, q)));
    const JTJ = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
    const JTr = Array.from({ length: k }, (_, a) => J.reduce((s, row, i) => s + row[a] * r[i], 0));
    let improved = false;
    for (let tries = 0; tries < 30; tries++) {
      const A = JTJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-30 : v)));
      const step = solve(A, JTr);
      if (!step) {
        lambda *= 10;
        continue;
      }
      const next = q.map((v, j) => v + step[j]);
      const s2 = sse(next);
      if (Number.isFinite(s2) && s2 <= cur) {
        const rel = (cur - s2) / Math.max(cur, 1e-300);
        const stepSmall = step.every((d, j) => Math.abs(d) <= 1e-10 * (Math.abs(q[j]) + 1e-10));
        q = next;
        cur = s2;
        lambda = Math.max(lambda / 10, 1e-15);
        improved = true;
        if (rel < 1e-14 || stepSmall) converged = true;
        break;
      }
      lambda *= 10;
    }
    if (!improved) {
      converged = true;
      break;
    }
    if (converged) break;
  }
  const p = full(q);
  const df = n - k;
  const s2 = cur / df;
  const J = wJ(q);
  const JTJ = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
  const covFree = invert(JTJ);
  const cov: number[][] | null = covFree
    ? m.params.map((_, a) => m.params.map((_, b) => {
        const ia = free.indexOf(a);
        const ib = free.indexOf(b);
        return ia < 0 || ib < 0 ? 0 : covFree[ia][ib] * s2;
      }))
    : null;
  const se = p.map((_, j) => (isFixed[j] ? 0 : cov && cov[j][j] > 0 ? Math.sqrt(cov[j][j]) : NaN));
  const tc = qt(1 - (1 - confidence) / 2, df);
  const ci = p.map((v, j) => [v - tc * se[j], v + tc * se[j]] as [number, number]);
  const wsum = w.reduce((a, b) => a + b, 0);
  const my = ys.reduce((s, y, i) => s + w[i] * y, 0) / wsum;
  const sst = ys.reduce((s, y, i) => s + w[i] * (y - my) ** 2, 0);
  return {
    model: m.id,
    params: p,
    se,
    ci,
    df,
    n,
    ss: cur,
    rSquared: sst > 0 ? 1 - cur / sst : NaN,
    syx: Math.sqrt(s2),
    derived: m.derived ? m.derived(p, ci) : [],
    converged,
    ambiguous: se.some((v, j) => !isFixed[j] && !Number.isFinite(v)),
    cov,
    confidence,
    f: m.f,
    fixed: isFixed,
    weight,
  };
}

/**
 * Half-width of the confidence band of the fitted curve at x: t × √(gᵀ C g), where g is the
 * gradient of the curve with respect to the parameters at x and C their covariance (the delta
 * method; Motulsky & Christopoulos, Fitting Models to Biological Data, 2004, ch. 15; Seber &
 * Wild, Nonlinear Regression, 1989, §5.1). NaN when the fit has no covariance.
 */
export function fitBand(fit: FitResult, x: number): number {
  if (!fit.cov || fit.ambiguous) return NaN;
  const f = fit.f;
  const g = jacobian(f, [x], fit.params)[0];
  let v = 0;
  for (let a = 0; a < g.length; a++) for (let b = 0; b < g.length; b++) v += g[a] * fit.cov[a][b] * g[b];
  return v >= 0 ? qt(1 - (1 - fit.confidence) / 2, fit.df) * Math.sqrt(v) : NaN;
}

/**
 * X for a given Y on the fitted curve, searching within [lo, hi] (the range of the standards).
 * Returns NaN when Y is outside the curve's range there.
 */
export function interpolateX(fit: FitResult, y: number, lo: number, hi: number): number {
  const f = (x: number) => fit.f(x, fit.params) - y;
  const N = 400;
  let prevX = lo;
  let prev = f(lo);
  if (prev === 0) return lo;
  for (let i = 1; i <= N; i++) {
    const x = lo + ((hi - lo) * i) / N;
    const v = f(x);
    if (v === 0) return x;
    if (Number.isFinite(v) && Number.isFinite(prev) && Math.sign(v) !== Math.sign(prev)) {
      let a = prevX, b = x, fa = prev;
      for (let k = 0; k < 200; k++) {
        const c = (a + b) / 2;
        const fc = f(c);
        if (Math.sign(fc) === Math.sign(fa)) {
          a = c;
          fa = fc;
        } else b = c;
        if (Math.abs(b - a) <= 1e-14 * Math.max(1, Math.abs(c))) break;
      }
      return (a + b) / 2;
    }
    prevX = x;
    prev = v;
  }
  return NaN;
}
