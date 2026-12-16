/**
 * Rank-based tests: Mann-Whitney, Wilcoxon matched-pairs signed rank,
 * Kruskal-Wallis with Dunn's multiple comparisons, and Friedman.
 *
 * Small samples without ties get exact P values (as Prism does); otherwise the
 * normal or chi-square approximation is used, with the correction for ties and
 * no continuity correction. Each result says which method was used.
 */
import { clean, median } from './descriptive';
import { chiSqUpper, pnorm } from './distributions';

/** Average ranks (1-based) with ties sharing the mean rank. Also returns the tie correction sum of (t^3 - t). */
export function rank(xs: readonly number[]): { ranks: number[]; tieSum: number; ties: boolean } {
  const order = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const ranks = new Array<number>(xs.length);
  let tieSum = 0;
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const r = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) ranks[order[k][1]] = r;
    const t = j - i + 1;
    tieSum += t * t * t - t;
    i = j + 1;
  }
  return { ranks, tieSum, ties: tieSum > 0 };
}

/** Exact upper-tail probability P(U >= u) for Mann-Whitney U with sizes m, n, no ties. */
function mwExactCdf(m: number, n: number): number[] {
  // Number of arrangements giving each U, by the standard recursion f(m,n,u) = f(m-1,n,u-n) + f(m,n-1,u).
  const maxU = m * n;
  let prev: number[][] = [];
  for (let i = 0; i <= m; i++) {
    const row: number[][] = [];
    for (let j = 0; j <= n; j++) {
      const arr = new Array<number>(i * j + 1).fill(0);
      if (i === 0 || j === 0) arr[0] = 1;
      else {
        const a = row[j - 1]; // f(i, j-1, u)
        const b = prev[j]; // f(i-1, j, u - j)
        for (let u = 0; u <= i * j; u++) arr[u] = (u < a.length ? a[u] : 0) + (u - j >= 0 && u - j < b.length ? b[u - j] : 0);
      }
      row.push(arr);
    }
    prev = row;
  }
  const counts = prev[n];
  let total = 0;
  for (const c of counts) total += c;
  return counts.slice(0, maxU + 1).map((c) => c / total);
}

export interface MannWhitneyResult {
  U: number;
  sumRankA: number;
  sumRankB: number;
  nA: number;
  nB: number;
  medianA: number;
  medianB: number;
  /** Hodges-Lehmann estimate of the difference (B − A). */
  hodgesLehmann: number;
  p: number;
  exact: boolean;
}

export function mannWhitney(rawA: ReadonlyArray<number | null>, rawB: ReadonlyArray<number | null>): MannWhitneyResult {
  const a = clean(rawA);
  const b = clean(rawB);
  const m = a.length;
  const n = b.length;
  if (m < 1 || n < 1) throw new Error('Each group needs at least one value.');
  const { ranks, tieSum, ties } = rank([...a, ...b]);
  const Ra = ranks.slice(0, m).reduce((s, r) => s + r, 0);
  const Rb = ranks.slice(m).reduce((s, r) => s + r, 0);
  const Ua = Ra - (m * (m + 1)) / 2;
  const U = Math.min(Ua, m * n - Ua);
  let p: number;
  const exact = !ties && m + n <= 50 && m * n <= 2500;
  if (exact) {
    const pmf = mwExactCdf(m, n);
    let lo = 0;
    for (let u = 0; u <= Math.floor(U + 1e-9); u++) lo += pmf[u];
    p = Math.min(1, 2 * lo);
  } else {
    const N = m + n;
    const mu = (m * n) / 2;
    const sigma = Math.sqrt(((m * n) / 12) * (N + 1 - tieSum / (N * (N - 1))));
    p = sigma > 0 ? 2 * pnorm(-Math.abs(Ua - mu) / sigma) : 1;
  }
  const diffs: number[] = [];
  for (const x of a) for (const y of b) diffs.push(y - x);
  return { U, sumRankA: Ra, sumRankB: Rb, nA: m, nB: n, medianA: median(a), medianB: median(b), hodgesLehmann: median(diffs), p, exact };
}

export interface WilcoxonResult {
  /** Sum of signed ranks (W), Prism's convention: positive ranks minus negative ranks. */
  W: number;
  sumPositive: number;
  sumNegative: number;
  nPairs: number;
  /** Pairs with a difference of zero, which this test leaves out. */
  zeros: number;
  medianDiff: number;
  p: number;
  exact: boolean;
}

/** Wilcoxon matched-pairs signed rank test of B − A. Rows with a missing value are skipped; zero differences are dropped. */
export function wilcoxon(rawA: ReadonlyArray<number | null>, rawB: ReadonlyArray<number | null>): WilcoxonResult {
  const d: number[] = [];
  const n0 = Math.min(rawA.length, rawB.length);
  for (let i = 0; i < n0; i++) {
    const x = rawA[i];
    const y = rawB[i];
    if (x === null || y === null || x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    d.push(y - x);
  }
  if (d.length < 1) throw new Error('A matched-pairs test needs values in both columns on the same rows.');
  const medianDiff = median(d);
  const nz = d.filter((v) => v !== 0);
  const zeros = d.length - nz.length;
  const n = nz.length;
  if (n === 0) return { W: 0, sumPositive: 0, sumNegative: 0, nPairs: d.length, zeros, medianDiff, p: 1, exact: true };
  const { ranks, tieSum, ties } = rank(nz.map(Math.abs));
  let Tp = 0;
  let Tn = 0;
  nz.forEach((v, i) => (v > 0 ? (Tp += ranks[i]) : (Tn += ranks[i])));
  const exact = !ties && n <= 50;
  let p: number;
  if (exact) {
    // Distribution of the positive rank sum: subsets of 1..n.
    const max = (n * (n + 1)) / 2;
    let c = new Array<number>(max + 1).fill(0);
    c[0] = 1;
    for (let k = 1; k <= n; k++) {
      const next = c.slice();
      for (let s = k; s <= max; s++) next[s] += c[s - k];
      c = next;
    }
    const total = 2 ** n;
    const T = Math.min(Tp, Tn);
    let lo = 0;
    for (let s = 0; s <= Math.floor(T + 1e-9); s++) lo += c[s];
    p = Math.min(1, (2 * lo) / total);
  } else {
    const mu = (n * (n + 1)) / 4;
    const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - tieSum / 48);
    p = sigma > 0 ? 2 * pnorm(-Math.abs(Tp - mu) / sigma) : 1;
  }
  return { W: Tp - Tn, sumPositive: Tp, sumNegative: -Tn, nPairs: n, zeros, medianDiff, p, exact };
}

export interface DunnRow {
  a: number;
  b: number;
  /** Difference in mean rank (a − b). */
  diff: number;
  z: number;
  /** Multiplicity-adjusted P value (Dunn: P × number of comparisons, at most 1). */
  p: number;
}

export interface KruskalWallisResult {
  H: number;
  df: number;
  p: number;
  groups: { n: number; median: number; meanRank: number; sumRank: number }[];
  dunn: DunnRow[];
}

export function kruskalWallis(rawGroups: ReadonlyArray<ReadonlyArray<number | null>>): KruskalWallisResult {
  const groups = rawGroups.map((g) => clean(g));
  if (groups.length < 2) throw new Error('Choose at least two data sets.');
  if (groups.some((g) => g.length === 0)) throw new Error('Every data set needs at least one value.');
  const all = groups.flat();
  const N = all.length;
  const { ranks, tieSum } = rank(all);
  let off = 0;
  const g = groups.map((xs) => {
    const r = ranks.slice(off, off + xs.length);
    off += xs.length;
    const sumRank = r.reduce((s, v) => s + v, 0);
    return { n: xs.length, median: median(xs), meanRank: sumRank / xs.length, sumRank };
  });
  const C = 1 - tieSum / (N * N * N - N);
  const H0 = (12 / (N * (N + 1))) * g.reduce((s, x) => s + (x.sumRank * x.sumRank) / x.n, 0) - 3 * (N + 1);
  const H = C > 0 ? H0 / C : 0;
  const df = groups.length - 1;
  const k = groups.length;
  const m = (k * (k - 1)) / 2;
  const dunn: DunnRow[] = [];
  // Dunn (1964) with the tie-corrected variance, as Prism uses.
  const varBase = (N * (N + 1)) / 12 - tieSum / (12 * (N - 1));
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      const diff = g[i].meanRank - g[j].meanRank;
      const se = Math.sqrt(varBase * (1 / g[i].n + 1 / g[j].n));
      const z = diff / se;
      const raw = 2 * pnorm(-Math.abs(z));
      dunn.push({ a: i, b: j, diff, z, p: Math.min(1, raw * m) });
    }
  return { H, df, p: chiSqUpper(H, df), groups: g, dunn };
}

export interface FriedmanResult {
  Q: number;
  df: number;
  p: number;
  nRows: number;
  rankSums: number[];
  dunn: DunnRow[];
}

/** Friedman test for matched rows (repeated measures). Rows with any missing value are left out. */
export function friedman(cols: ReadonlyArray<ReadonlyArray<number | null>>): FriedmanResult {
  const k = cols.length;
  if (k < 2) throw new Error('Choose at least two data sets.');
  const nRows = Math.min(...cols.map((c) => c.length));
  const rows: number[][] = [];
  for (let r = 0; r < nRows; r++) {
    const row = cols.map((c) => c[r]);
    if (row.every((v) => v !== null && v !== undefined && Number.isFinite(v))) rows.push(row as number[]);
  }
  const n = rows.length;
  if (n < 2) throw new Error('Friedman test needs at least two complete rows.');
  const R = new Array<number>(k).fill(0);
  let tieSum = 0;
  for (const row of rows) {
    const rk = rank(row);
    rk.ranks.forEach((v, j) => (R[j] += v));
    tieSum += rk.tieSum;
  }
  const Q0 = (12 / (n * k * (k + 1))) * R.reduce((s, v) => s + v * v, 0) - 3 * n * (k + 1);
  const C = 1 - tieSum / (n * (k * k * k - k));
  const Q = C > 0 ? Q0 / C : 0;
  const m = (k * (k - 1)) / 2;
  const se = Math.sqrt((k * (k + 1)) / (6 * n));
  const dunn: DunnRow[] = [];
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      const diff = (R[i] - R[j]) / n;
      const z = diff / se;
      dunn.push({ a: i, b: j, diff: R[i] - R[j], z, p: Math.min(1, 2 * pnorm(-Math.abs(z)) * m) });
    }
  return { Q, df: k - 1, p: chiSqUpper(Q, k - 1), nRows: n, rankSums: R, dunn };
}
