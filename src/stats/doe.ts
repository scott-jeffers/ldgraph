/**
 * Design of experiments: classical designs, response surface fits, and desirability.
 *
 * Designs (coded −1…+1): two-level full and fractional factorials with the minimum-aberration
 * generators tabulated in the NIST/SEMATECH e-Handbook of Statistical Methods, section 5.3.3.4.7;
 * Plackett-Burman screening designs (Plackett RL, Burman JP. Biometrika 1946;33:305-25);
 * central composite designs (Box GEP, Wilson KB. J R Stat Soc B 1951;13:1-45) with rotatable
 * α = F^(1/4) or face-centred α = 1; Box-Behnken designs (Box GEP, Behnken DW. Technometrics
 * 1960;2:455-75). Model fitting by least squares in coded units with lack-of-fit and
 * predicted R² from PRESS (Montgomery DC. Design and Analysis of Experiments, 9th ed.,
 * Wiley 2017, chapters 6 and 11). Stationary point and canonical analysis as in Myers RH,
 * Montgomery DC, Anderson-Cook CM. Response Surface Methodology, 4th ed., Wiley 2016,
 * section 6.3. Desirability functions of Derringer G, Suich R. J Qual Technol 1980;12:214-9.
 */
import { fUpper, qt, tTwoTailed } from './distributions';
import { invert } from './linalg';

export type DesignKind = 'full' | 'fractional' | 'pb' | 'ccd' | 'bbd';

/** Generators by number of factors and fraction p (letters A…H are the factors). */
export const FRACTIONS: Record<number, Record<number, string[]>> = {
  3: { 1: ['AB'] },
  4: { 1: ['ABC'] },
  5: { 1: ['ABCD'], 2: ['AB', 'AC'] },
  6: { 1: ['ABCDE'], 2: ['ABC', 'BCD'], 3: ['AB', 'AC', 'BC'] },
  7: { 1: ['ABCDEF'], 2: ['ABCD', 'ABDE'], 3: ['ABC', 'BCD', 'ACD'], 4: ['AB', 'AC', 'BC', 'ABC'] },
  8: { 2: ['ABCD', 'ABEF'], 3: ['ABC', 'ABD', 'BCDE'], 4: ['BCD', 'ACD', 'ABC', 'ABD'] },
};

/** Resolution of a fraction: the shortest word in its defining relation. */
export function resolution(k: number, p: number): number {
  const gens = FRACTIONS[k]?.[p];
  if (!gens) return Infinity;
  // Each generator X = word gives the defining word word·X; products of these words too.
  const base = k - p;
  const words = gens.map((g, i) => new Set([...g.split('').map((c) => c.charCodeAt(0) - 65), base + i]));
  let shortest = Infinity;
  for (let mask = 1; mask < 1 << words.length; mask++) {
    const w = new Set<number>();
    words.forEach((word, i) => {
      if (!(mask & (1 << i))) return;
      for (const f of word) (w.has(f) ? w.delete(f) : w.add(f));
    });
    shortest = Math.min(shortest, w.size);
  }
  return shortest;
}

/** Two-level full factorial in standard (Yates) order: the first factor changes fastest. */
export function fullFactorial(k: number): number[][] {
  return Array.from({ length: 1 << k }, (_, r) => Array.from({ length: k }, (_, j) => ((r >> j) & 1 ? 1 : -1)));
}

export function fractionalFactorial(k: number, p: number): number[][] {
  const gens = FRACTIONS[k]?.[p];
  if (!gens) throw new Error(`No ${k}-factor design with 1/${1 << p} of the runs is offered.`);
  return fullFactorial(k - p).map((row) => [...row, ...gens.map((g) => g.split('').reduce((s, c) => s * row[c.charCodeAt(0) - 65], 1))]);
}

/** Plackett-Burman generating rows (N = 12, 20, 24); powers of two come from Sylvester's construction. */
const PB_ROWS: Record<number, string> = {
  12: '++-+++---+-',
  20: '++--++++-+-+----++-',
  24: '+++++-+-++--++--+-+----',
};
export const PB_SIZES = [8, 12, 16, 20, 24, 32];

export function plackettBurman(k: number): number[][] {
  const N = PB_SIZES.find((n) => n > k);
  if (!N) throw new Error('Plackett-Burman designs here go up to 31 factors.');
  let M: number[][];
  if (PB_ROWS[N]) {
    const g = PB_ROWS[N].split('').map((c) => (c === '+' ? 1 : -1));
    M = Array.from({ length: N - 1 }, (_, r) => Array.from({ length: N - 1 }, (_, j) => g[(j - r + (N - 1)) % (N - 1)]));
    M.push(new Array<number>(N - 1).fill(-1));
  } else {
    // Sylvester Hadamard matrix; drop its all-ones first column.
    let H = [[1]];
    while (H.length < N) H = [...H.map((r) => [...r, ...r]), ...H.map((r) => [...r, ...r.map((v) => -v)])];
    M = H.map((r) => r.slice(1));
  }
  return M.map((r) => r.slice(0, k));
}

/** Axial distance of a central composite design: rotatable (F^¼, F the factorial runs) or face-centred (1). */
export function ccdAlpha(k: number, face: boolean): number {
  if (face) return 1;
  const F = k >= 5 ? 1 << (k - 1) : 1 << k;
  return F ** 0.25;
}

export function centralComposite(k: number, face: boolean): number[][] {
  if (k < 2) throw new Error('A central composite design needs at least two factors.');
  const cube = k >= 5 ? fractionalFactorial(k, 1) : fullFactorial(k);
  const a = ccdAlpha(k, face);
  const star: number[][] = [];
  for (let j = 0; j < k; j++)
    for (const s of [-a, a]) {
      const r = new Array<number>(k).fill(0);
      r[j] = s;
      star.push(r);
    }
  return [...cube, ...star];
}

export function boxBehnken(k: number): number[][] {
  if (k < 3 || k > 5) throw new Error('Box-Behnken designs here take 3 to 5 factors.');
  const out: number[][] = [];
  for (let a = 0; a < k; a++)
    for (let b = a + 1; b < k; b++)
      for (const [u, v] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ]) {
        const r = new Array<number>(k).fill(0);
        r[a] = u;
        r[b] = v;
        out.push(r);
      }
  return out;
}

export interface DesignSpec {
  kind: DesignKind;
  k: number;
  /** Fractional factorial: the fraction exponent p (½ is 1, ¼ is 2…). */
  p?: number;
  /** Central composite: face-centred (α = 1) instead of rotatable. */
  face?: boolean;
  center?: number;
  replicates?: number;
}

/** The coded design rows, replicated, then center points; standard order. */
export function makeDesign(s: DesignSpec): number[][] {
  const base =
    s.kind === 'full'
      ? fullFactorial(s.k)
      : s.kind === 'fractional'
        ? fractionalFactorial(s.k, s.p ?? 1)
        : s.kind === 'pb'
          ? plackettBurman(s.k)
          : s.kind === 'ccd'
            ? centralComposite(s.k, !!s.face)
            : boxBehnken(s.k);
  const reps = Math.max(1, s.replicates ?? 1);
  const rows: number[][] = [];
  for (let r = 0; r < reps; r++) rows.push(...base.map((x) => x.slice()));
  for (let c = 0; c < (s.center ?? 0); c++) rows.push(new Array<number>(s.k).fill(0));
  return rows;
}

/** A seeded shuffle of run indexes (mulberry32), so a design's run order can be made again. */
export function runOrder(n: number, seed: number): number[] {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

// ------------------------------------------------------------------ Model fitting

export type DoeModel = 'linear' | 'interactions' | 'quadratic';

export interface DoeTerm {
  name: string;
  /** Factor indexes: [i] main effect, [i, j] interaction, [i, i] square. */
  f: number[];
}

export function modelTerms(names: string[], model: DoeModel): DoeTerm[] {
  const k = names.length;
  const terms: DoeTerm[] = names.map((n, i) => ({ name: n, f: [i] }));
  if (model !== 'linear')
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) terms.push({ name: `${names[i]} × ${names[j]}`, f: [i, j] });
  if (model === 'quadratic') for (let i = 0; i < k; i++) terms.push({ name: `${names[i]}²`, f: [i, i] });
  return terms;
}

export const termValue = (t: DoeTerm, x: number[]) => t.f.reduce((s, i) => s * x[i], 1);

export interface DoeFit {
  n: number;
  terms: DoeTerm[];
  /** Intercept first, then one per term, in coded units. */
  coef: number[];
  se: number[];
  t: number[];
  p: number[];
  ci: [number, number][];
  /** (X'X)⁻¹, for prediction intervals. */
  xtxInv: number[][];
  mse: number;
  dfe: number;
  sse: number;
  sst: number;
  rSquared: number;
  adjRSquared: number;
  predRSquared: number;
  press: number;
  /** Type III test of each term (drop the one column). */
  tests: { name: string; ss: number; df: number; F: number; p: number }[];
  model: { ss: number; df: number; F: number; p: number };
  lackOfFit: { ss: number; df: number; F: number; p: number; pureSS: number; pureDF: number } | null;
}

function lsq(X: number[][], y: number[]) {
  const p = X[0].length;
  const A = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(A);
  if (!inv) return null;
  const Xty = Array.from({ length: p }, (_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
  const fitted = X.map((r) => r.reduce((s, v, j) => s + v * beta[j], 0));
  const sse = y.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0);
  return { beta, inv, fitted, sse };
}

/** Least-squares fit in coded units. `x` rows are coded factor settings. */
export function fitDoe(y: number[], x: number[][], names: string[], model: DoeModel, confidence = 0.95): DoeFit {
  const n = y.length;
  const terms = modelTerms(names, model);
  const X = x.map((r) => [1, ...terms.map((t) => termValue(t, r))]);
  const p = X[0].length;
  if (n <= p) throw new Error(`This model has ${p} coefficients, so it needs more than ${p} runs with a response. Choose a simpler model or add runs.`);
  const fit = lsq(X, y);
  if (!fit) throw new Error('The model could not be fit: some terms cannot be told apart with these runs (they are aliased). Choose a simpler model.');
  const dfe = n - p;
  const mse = fit.sse / dfe;
  const ybar = y.reduce((s, v) => s + v, 0) / n;
  const sst = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
  const tc = qt(1 - (1 - confidence) / 2, dfe);
  const se = fit.inv.map((r, j) => Math.sqrt(r[j] * mse));
  const tv = fit.beta.map((b, j) => b / se[j]);
  // PRESS from the leverages.
  let press = 0;
  X.forEach((r, i) => {
    const h = r.reduce((s, a, u) => s + a * r.reduce((v, b, w) => v + b * fit.inv[u][w], 0), 0);
    press += ((y[i] - fit.fitted[i]) / (1 - h)) ** 2;
  });
  const tests = terms.map((t, q) => {
    const keep = X[0].map((_, j) => j).filter((j) => j !== q + 1);
    const red = lsq(
      X.map((r) => keep.map((j) => r[j])),
      y,
    );
    const ss = red ? red.sse - fit.sse : NaN;
    const F = ss / mse;
    return { name: t.name, ss, df: 1, F, p: fUpper(F, 1, dfe) };
  });
  const ssm = sst - fit.sse;
  const Fm = ssm / (p - 1) / mse;
  // Pure error from runs at identical settings.
  const groups = new Map<string, number[]>();
  x.forEach((r, i) => {
    const key = r.map((v) => v.toFixed(9)).join(',');
    groups.set(key, [...(groups.get(key) ?? []), y[i]]);
  });
  let pureSS = 0;
  let pureDF = 0;
  for (const g of groups.values()) {
    const m = g.reduce((s, v) => s + v, 0) / g.length;
    pureSS += g.reduce((s, v) => s + (v - m) ** 2, 0);
    pureDF += g.length - 1;
  }
  const lofDF = dfe - pureDF;
  const lackOfFit =
    pureDF > 0 && lofDF > 0
      ? (() => {
          const ss = fit.sse - pureSS;
          const F = ss / lofDF / (pureSS / pureDF);
          return { ss, df: lofDF, F, p: fUpper(F, lofDF, pureDF), pureSS, pureDF };
        })()
      : null;
  return {
    n,
    terms,
    coef: fit.beta,
    se,
    t: tv,
    p: tv.map((v) => tTwoTailed(v, dfe)),
    ci: fit.beta.map((b, j) => [b - tc * se[j], b + tc * se[j]] as [number, number]),
    xtxInv: fit.inv,
    mse,
    dfe,
    sse: fit.sse,
    sst,
    rSquared: ssm / sst,
    adjRSquared: 1 - mse / (sst / (n - 1)),
    predRSquared: 1 - press / sst,
    press,
    tests,
    model: { ss: ssm, df: p - 1, F: Fm, p: fUpper(Fm, p - 1, dfe) },
    lackOfFit,
  };
}

/** Prediction at coded settings, with the half-width of its confidence interval of the mean. */
export function predict(f: DoeFit, x: number[], confidence = 0.95): { y: number; half: number } {
  const row = [1, ...f.terms.map((t) => termValue(t, x))];
  const y = row.reduce((s, v, j) => s + v * f.coef[j], 0);
  const v = row.reduce((s, a, u) => s + a * row.reduce((w, b, q) => w + b * f.xtxInv[u][q], 0), 0) * f.mse;
  return { y, half: qt(1 - (1 - confidence) / 2, f.dfe) * Math.sqrt(Math.max(0, v)) };
}

/** Stationary point of a full quadratic: solve b + 2Bx = 0; eigenvalues of B say max, min or saddle. */
export function stationaryPoint(f: DoeFit, k: number): { x: number[]; y: number; eigen: number[]; kind: 'maximum' | 'minimum' | 'saddle' } | null {
  const b = new Array<number>(k).fill(0);
  const B = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let quad = false;
  f.terms.forEach((t, q) => {
    const c = f.coef[q + 1];
    if (t.f.length === 1) b[t.f[0]] = c;
    else if (t.f[0] === t.f[1]) {
      B[t.f[0]][t.f[0]] = c;
      quad = true;
    } else {
      B[t.f[0]][t.f[1]] = c / 2;
      B[t.f[1]][t.f[0]] = c / 2;
    }
  });
  if (!quad) return null;
  const inv = invert(B);
  if (!inv) return null;
  const x = inv.map((r) => -0.5 * r.reduce((s, v, j) => s + v * b[j], 0));
  const eigen = symEigen(B);
  const kind = eigen.every((e) => e < 0) ? 'maximum' : eigen.every((e) => e > 0) ? 'minimum' : 'saddle';
  return { x, y: predict(f, x).y, eigen, kind };
}

/** Eigenvalues of a small symmetric matrix (Jacobi rotations), largest first. */
export function symEigen(S: number[][]): number[] {
  const n = S.length;
  const A = S.map((r) => r.slice());
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
  }
  return A.map((r, i) => r[i]).sort((a, b) => b - a);
}

// ------------------------------------------------------------------ Desirability

export type Goal = 'maximize' | 'minimize' | 'target' | 'none';
export interface GoalSpec {
  goal: Goal;
  low: number;
  high: number;
  target?: number;
  /** Importance in the overall desirability (default 1). */
  weight?: number;
}

/** Derringer-Suich desirability of one response value, 0 to 1 (shape exponents 1). */
export function desirability(y: number, g: GoalSpec): number {
  if (g.goal === 'none') return 1;
  const { low, high } = g;
  if (!(high > low)) return NaN;
  if (g.goal === 'maximize') return y <= low ? 0 : y >= high ? 1 : (y - low) / (high - low);
  if (g.goal === 'minimize') return y >= high ? 0 : y <= low ? 1 : (high - y) / (high - low);
  const T = g.target ?? (low + high) / 2;
  if (y < low || y > high) return 0;
  return y <= T ? (T - low > 0 ? (y - low) / (T - low) : 1) : high - T > 0 ? (high - y) / (high - T) : 1;
}

/** Weighted geometric mean of the individual desirabilities of responses with a goal. */
export function overallDesirability(ys: number[], goals: GoalSpec[]): number {
  let wsum = 0;
  let logsum = 0;
  for (let i = 0; i < ys.length; i++) {
    const g = goals[i];
    if (!g || g.goal === 'none') continue;
    const d = desirability(ys[i], g);
    const w = g.weight ?? 1;
    if (!(d > 0)) return 0;
    wsum += w;
    logsum += w * Math.log(d);
  }
  return wsum ? Math.exp(logsum / wsum) : NaN;
}

/**
 * The settings in the box [lo, hi] (coded) that maximize f: a grid over the box, then
 * coordinate searches with shrinking steps from the best few grid points.
 */
export function maximizeInBox(f: (x: number[]) => number, k: number, lo: number[], hi: number[]): { x: number[]; value: number } {
  const per = k <= 2 ? 21 : k === 3 ? 11 : k === 4 ? 7 : 5;
  const starts: { x: number[]; v: number }[] = [];
  const total = per ** Math.min(k, 6);
  for (let idx = 0; idx < total; idx++) {
    let r = idx;
    const x = Array.from({ length: k }, (_, j) => {
      const s = r % per;
      r = Math.floor(r / per);
      return lo[j] + ((hi[j] - lo[j]) * s) / (per - 1);
    });
    starts.push({ x, v: f(x) });
  }
  starts.sort((a, b) => (Number.isFinite(b.v) ? b.v : -Infinity) - (Number.isFinite(a.v) ? a.v : -Infinity));
  let best = { x: starts[0].x, value: starts[0].v };
  for (const s of starts.slice(0, 5)) {
    const x = s.x.slice();
    let v = s.v;
    let step = Math.max(...hi.map((h, j) => h - lo[j])) / (per - 1);
    while (step > 1e-7) {
      let improved = false;
      for (let j = 0; j < k; j++)
        for (const d of [-step, step]) {
          const y = x.slice();
          y[j] = Math.min(hi[j], Math.max(lo[j], y[j] + d));
          const w = f(y);
          if (w > v + 1e-15) {
            v = w;
            x[j] = y[j];
            improved = true;
          }
        }
      if (!improved) step /= 2;
    }
    if (v > best.value || !Number.isFinite(best.value)) best = { x, value: v };
  }
  return best;
}
