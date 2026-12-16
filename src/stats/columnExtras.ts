/**
 * Outliers (Grubbs), ROC curves and Bland-Altman agreement for Column tables.
 */
import { ibeta, pnorm, pt, qnorm, qt } from './distributions';

const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
const sd = (x: number[]) => {
  const m = mean(x);
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1));
};

// ------------------------------------------------------------------ Grubbs

export interface GrubbsStep {
  value: number;
  G: number;
  critical: number;
  p: number;
  n: number;
}

/**
 * Two-sided Grubbs test (Grubbs 1969), repeated until no outlier is found (the iterative
 * use is how many labs apply it; each step is the test on the values left). The critical
 * value and the P value use the Student t form in the NIST/SEMATECH e-Handbook of
 * Statistical Methods, section 1.3.5.17: G_crit = (n−1)/√n · √(t²/(n−2+t²)) with
 * t = t(α/(2n), n−2), and P = min(1, 2n·P(T > t_G)).
 */
export function grubbs(values: number[], alpha = 0.05, iterate = true): { steps: GrubbsStep[]; outliers: number[]; kept: number[] } {
  let x = [...values];
  const steps: GrubbsStep[] = [];
  const outliers: number[] = [];
  while (x.length >= 3) {
    const n = x.length;
    const m = mean(x);
    const s = sd(x);
    if (!(s > 0)) break;
    let k = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x[i] - m) > Math.abs(x[k] - m)) k = i;
    const G = Math.abs(x[k] - m) / s;
    const tc = qt(1 - alpha / (2 * n), n - 2);
    const critical = ((n - 1) / Math.sqrt(n)) * Math.sqrt((tc * tc) / (n - 2 + tc * tc));
    const den = (n - 1) ** 2 - n * G * G;
    const tG = den > 0 ? Math.sqrt((n * (n - 2) * G * G) / den) : Infinity;
    const p = Math.min(1, 2 * n * (1 - pt(tG, n - 2)));
    steps.push({ value: x[k], G, critical, p, n });
    if (G <= critical) break;
    outliers.push(x[k]);
    x = x.filter((_, i) => i !== k);
    if (!iterate) break;
  }
  return { steps, outliers, kept: x };
}

// ------------------------------------------------------------------ Exact binomial CI

/** Clopper-Pearson exact confidence interval of a proportion (Clopper & Pearson 1934). */
export function clopperPearson(k: number, n: number, confidence = 0.95): [number, number] {
  const a = (1 - confidence) / 2;
  const betaInv = (p: number, A: number, B: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      if (ibeta(mid, A, B) < p) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const low = k === 0 ? 0 : betaInv(a, k, n - k + 1);
  const high = k === n ? 1 : betaInv(1 - a, k + 1, n - k);
  return [low, high];
}

// ------------------------------------------------------------------ ROC

export interface RocPoint {
  /** Values above this cutoff (or ≥ when 'ge') are called positive. */
  cutoff: number;
  sensitivity: number;
  sensCI: [number, number];
  specificity: number;
  specCI: [number, number];
  likelihoodRatio: number;
}

export interface RocResult {
  auc: number;
  se: number;
  ci: [number, number];
  p: number;
  nControls: number;
  nPatients: number;
  points: RocPoint[];
}

/**
 * ROC curve with patients expected to have higher values. AUC is the Mann-Whitney
 * probability P(patient > control) + ½P(tie). SE from Hanley & McNeil (1982, Radiology
 * 143:29), CI as AUC ± z·SE clipped to [0, 1], and P against AUC = 0.5 from z = (AUC − 0.5)/SE.
 * Cutoffs are midpoints between adjacent distinct values; sensitivity and specificity
 * get Clopper-Pearson exact CIs.
 */
export function roc(controls: number[], patients: number[], confidence = 0.95): RocResult {
  const n0 = controls.length;
  const n1 = patients.length;
  if (n0 < 1 || n1 < 1) throw new Error('ROC needs values in both the control and the patient data sets.');
  let wins = 0;
  for (const p of patients) for (const c of controls) wins += p > c ? 1 : p === c ? 0.5 : 0;
  const A = wins / (n0 * n1);
  const Q1 = A / (2 - A);
  const Q2 = (2 * A * A) / (1 + A);
  const se = Math.sqrt((A * (1 - A) + (n1 - 1) * (Q1 - A * A) + (n0 - 1) * (Q2 - A * A)) / (n0 * n1));
  const z = qnorm(1 - (1 - confidence) / 2);
  const zA = se > 0 ? (A - 0.5) / se : Infinity;
  const p = se > 0 ? 2 * (1 - pnorm(Math.abs(zA))) : 0;
  const all = [...new Set([...controls, ...patients])].sort((a, b) => a - b);
  const points: RocPoint[] = [];
  for (let i = 0; i < all.length - 1; i++) {
    const cut = (all[i] + all[i + 1]) / 2;
    const tp = patients.filter((v) => v > cut).length;
    const tn = controls.filter((v) => v < cut).length;
    const sens = tp / n1;
    const spec = tn / n0;
    points.push({
      cutoff: cut,
      sensitivity: sens,
      sensCI: clopperPearson(tp, n1, confidence),
      specificity: spec,
      specCI: clopperPearson(tn, n0, confidence),
      likelihoodRatio: spec < 1 ? sens / (1 - spec) : Infinity,
    });
  }
  return { auc: A, se, ci: [Math.max(0, A - z * se), Math.min(1, A + z * se)], p, nControls: n0, nPatients: n1, points };
}

// ------------------------------------------------------------------ Bland-Altman

export interface BlandAltman {
  n: number;
  bias: number;
  sdDiff: number;
  loa: [number, number];
  biasCI: [number, number];
  diffs: number[];
  averages: number[];
}

/**
 * Bland-Altman agreement between two methods measured on the same subjects (Bland &
 * Altman 1986, Lancet i:307): difference A − B against the average, bias = mean
 * difference, 95% limits of agreement = bias ± 1.96·SD, and a t-based CI of the bias.
 */
export function blandAltman(a: (number | null)[], b: (number | null)[], confidence = 0.95): BlandAltman {
  const diffs: number[] = [];
  const averages: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    diffs.push(x - y);
    averages.push((x + y) / 2);
  }
  const n = diffs.length;
  if (n < 2) throw new Error('Bland-Altman needs at least two rows with values in both data sets.');
  const bias = mean(diffs);
  const s = sd(diffs);
  const zq = qnorm(1 - (1 - confidence) / 2);
  const tq = qt(1 - (1 - confidence) / 2, n - 1);
  const h = (tq * s) / Math.sqrt(n);
  return { n, bias, sdDiff: s, loa: [bias - zq * s, bias + zq * s], biasCI: [bias - h, bias + h], diffs, averages };
}
