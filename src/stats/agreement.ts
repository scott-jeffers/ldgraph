/**
 * Agreement between two raters (Cohen's kappa) and stratified 2×2 tables
 * (Cochran-Mantel-Haenszel). Checked against statsmodels' cohens_kappa and StratifiedTable.
 */
import { chiSqUpper, pnorm, qnorm } from './distributions';

export type KappaWeights = 'none' | 'linear' | 'quadratic';

export interface KappaResult {
  kappa: number;
  /** Asymptotic SE (Fleiss, Cohen and Everitt 1969), for the CI. */
  se: number;
  ci: [number, number];
  /** SE under kappa = 0, for the z test. */
  se0: number;
  z: number;
  p: number;
  observed: number;
  expected: number;
  /** Largest kappa the margins allow. */
  kappaMax: number;
  n: number;
  k: number;
}

/**
 * Cohen's kappa for a square table: rows are rater 1's categories, columns rater 2's, in
 * the same order. Cohen J (1960), Educ Psychol Meas 20:37-46; weighted kappa, Cohen J
 * (1968), Psychol Bull 70:213-220; variances, Fleiss JL, Cohen J, Everitt BS (1969),
 * Psychol Bull 72:323-327. Linear weights are 1 − |i − j|/(k − 1); quadratic
 * 1 − (i − j)²/(k − 1)².
 */
export function cohensKappa(table: number[][], weights: KappaWeights = 'none', confidence = 0.95): KappaResult {
  const k = table.length;
  if (k < 2 || table.some((r) => r.length !== k)) throw new Error("Cohen's kappa needs a square table: the same categories in the rows (rater 1) and the columns (rater 2).");
  const n = table.flat().reduce((a, b) => a + b, 0);
  if (!(n > 0)) throw new Error('Enter the counts first.');
  const p = table.map((r) => r.map((v) => v / n));
  const row = p.map((r) => r.reduce((a, b) => a + b, 0));
  const col = p[0].map((_, j) => p.reduce((a, r) => a + r[j], 0));
  const w = (i: number, j: number) =>
    weights === 'linear' ? 1 - Math.abs(i - j) / (k - 1) : weights === 'quadratic' ? 1 - ((i - j) * (i - j)) / ((k - 1) * (k - 1)) : i === j ? 1 : 0;
  let po = 0;
  let pe = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      po += w(i, j) * p[i][j];
      pe += w(i, j) * row[i] * col[j];
    }
  if (pe >= 1) throw new Error('Kappa is undefined when both raters always use one category.');
  const kappa = (po - pe) / (1 - pe);
  // Weighted row and column means of the weights.
  const wRow = Array.from({ length: k }, (_, i) => col.reduce((a, c, j) => a + c * w(i, j), 0));
  const wCol = Array.from({ length: k }, (_, j) => row.reduce((a, r, i) => a + r * w(i, j), 0));
  let a = 0;
  let a0 = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const d = w(i, j) - (wRow[i] + wCol[j]) * (1 - kappa);
      a += p[i][j] * d * d;
      const d0 = w(i, j) - (wRow[i] + wCol[j]);
      a0 += row[i] * col[j] * d0 * d0;
    }
  const fac = 1 / ((1 - pe) * (1 - pe) * n);
  const varK = (a - (kappa - pe * (1 - kappa)) ** 2) * fac;
  const var0 = (a0 - pe * pe) * fac;
  const se = Math.sqrt(Math.max(0, varK));
  const se0 = Math.sqrt(Math.max(0, var0));
  const zc = qnorm(1 - (1 - confidence) / 2);
  const z = kappa / se0;
  // Unweighted agreement expected by chance, for kappa max.
  let peU = 0;
  let minSum = 0;
  for (let i = 0; i < k; i++) {
    peU += row[i] * col[i];
    minSum += Math.min(row[i], col[i]);
  }
  return {
    kappa,
    se,
    ci: [kappa - zc * se, kappa + zc * se],
    se0,
    z,
    p: 2 * (1 - pnorm(Math.abs(z))),
    observed: po,
    expected: pe,
    kappaMax: (minSum - peU) / (1 - peU),
    n,
    k,
  };
}

/** Landis JR, Koch GG (1977), Biometrics 33:159-174: words for the strength of agreement. */
export function kappaWords(kappa: number): string {
  if (kappa < 0) return 'Poor (less than chance)';
  if (kappa <= 0.2) return 'Slight';
  if (kappa <= 0.4) return 'Fair';
  if (kappa <= 0.6) return 'Moderate';
  if (kappa <= 0.8) return 'Substantial';
  return 'Almost perfect';
}

export interface StratumResult {
  /** [[a, b], [c, d]]: rows are the groups, columns the outcomes. */
  cells: [[number, number], [number, number]];
  oddsRatio: number;
  n: number;
}

export interface CmhResult {
  strata: StratumResult[];
  /** Mantel-Haenszel common odds ratio, with the Robins-Breslow-Greenland CI. */
  oddsRatio: number;
  logOrSE: number;
  orCI: [number, number];
  /** Mantel-Haenszel common relative risk (first outcome column). */
  riskRatio: number;
  chi2: number;
  p: number;
  corrected: boolean;
  /** Breslow-Day test that the odds ratio is the same in every stratum. */
  breslowDay: { chi2: number; df: number; p: number } | null;
  n: number;
}

/**
 * The Cochran-Mantel-Haenszel test of no association in K stratified 2×2 tables, the
 * Mantel-Haenszel common odds ratio and relative risk, and the Breslow-Day test of equal
 * odds ratios. Mantel N, Haenszel W (1959), J Natl Cancer Inst 22:719-748; Robins J,
 * Breslow N, Greenland S (1986), Biometrics 42:311-323; Breslow NE, Day NE (1980),
 * Statistical Methods in Cancer Research I, IARC.
 */
export function cmh(strata: [[number, number], [number, number]][], correction = false, confidence = 0.95): CmhResult {
  const used = strata.filter(([[a, b], [c, d]]) => a + b + c + d > 1);
  if (used.length < 1) throw new Error('Enter at least one stratum: two rows of counts.');
  let sumR = 0;
  let sumS = 0;
  let sPR = 0;
  let sPSQR = 0;
  let sQS = 0;
  let rrNum = 0;
  let rrDen = 0;
  let obs = 0;
  let exp = 0;
  let varA = 0;
  let N = 0;
  for (const [[a, b], [c, d]] of used) {
    const n = a + b + c + d;
    N += n;
    const P = (a + d) / n;
    const Q = (b + c) / n;
    const R = (a * d) / n;
    const S = (b * c) / n;
    sumR += R;
    sumS += S;
    sPR += P * R;
    sPSQR += P * S + Q * R;
    sQS += Q * S;
    rrNum += (a * (c + d)) / n;
    rrDen += (c * (a + b)) / n;
    obs += a;
    exp += ((a + b) * (a + c)) / n;
    varA += ((a + b) * (c + d) * (a + c) * (b + d)) / (n * n * (n - 1));
  }
  if (!(sumR > 0 && sumS > 0)) throw new Error('The common odds ratio is zero or infinite: some cells are empty in every stratum.');
  const or = sumR / sumS;
  const v = sPR / (2 * sumR * sumR) + sPSQR / (2 * sumR * sumS) + sQS / (2 * sumS * sumS);
  const se = Math.sqrt(v);
  const zc = qnorm(1 - (1 - confidence) / 2);
  const dev = Math.max(0, Math.abs(obs - exp) - (correction ? 0.5 : 0));
  const chi2 = (dev * dev) / varA;
  // Breslow-Day: each stratum's first cell expected under the common odds ratio.
  let bd: CmhResult['breslowDay'] = null;
  if (used.length > 1) {
    let stat = 0;
    for (const [[a, b], [c, d]] of used) {
      const apb = a + b;
      const apc = a + c;
      const dma = d - a;
      const qa = 1 - or;
      const qb = or * (apb + apc) + dma;
      const qc = -or * apb * apc;
      const e = Math.abs(qa) < 1e-12 ? -qc / qb : (-qb + Math.sqrt(qb * qb - 4 * qa * qc)) / (2 * qa);
      const ve = 1 / (1 / e + 1 / (apc - e) + 1 / (apb - e) + 1 / (dma + e));
      stat += ((a - e) * (a - e)) / ve;
    }
    bd = { chi2: stat, df: used.length - 1, p: chiSqUpper(stat, used.length - 1) };
  }
  return {
    strata: used.map((cells) => {
      const [[a, b], [c, d]] = cells;
      return { cells, oddsRatio: (a * d) / (b * c), n: a + b + c + d };
    }),
    oddsRatio: or,
    logOrSE: se,
    orCI: [Math.exp(Math.log(or) - zc * se), Math.exp(Math.log(or) + zc * se)],
    riskRatio: rrNum / rrDen,
    chi2,
    p: chiSqUpper(chi2, 1),
    corrected: correction,
    breslowDay: bd,
    n: N,
  };
}
