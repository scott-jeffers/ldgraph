/**
 * Kaplan-Meier survival curves, the log-rank (Mantel-Cox) and Gehan-Breslow-Wilcoxon
 * tests, and the Mantel-Haenszel hazard ratio. Checked against statsmodels.
 */
import { chiSqUpper, qnorm } from './distributions';

export interface Subject {
  time: number;
  /** true = event (death), false = censored. */
  event: boolean;
}

export interface KMStep {
  time: number;
  atRisk: number;
  events: number;
  censored: number;
  /** Survival fraction just after this time. */
  survival: number;
  /** Greenwood standard error of the survival fraction. */
  se: number;
}

export interface KMCurve {
  n: number;
  events: number;
  steps: KMStep[];
  /** Median survival (R's convention when the curve sits exactly at 50%); Infinity when undefined. */
  median: number;
}

export function kaplanMeier(subjects: readonly Subject[]): KMCurve {
  const sorted = [...subjects].sort((a, b) => a.time - b.time);
  const times = [...new Set(sorted.map((s) => s.time))];
  let atRisk = sorted.length;
  let S = 1;
  let gw = 0;
  const steps: KMStep[] = [];
  for (const t of times) {
    const here = sorted.filter((s) => s.time === t);
    const d = here.filter((s) => s.event).length;
    const c = here.length - d;
    if (d > 0) {
      S *= 1 - d / atRisk;
      if (atRisk > d) gw += d / (atRisk * (atRisk - d));
    }
    steps.push({ time: t, atRisk, events: d, censored: c, survival: S, se: S * Math.sqrt(gw) });
    atRisk -= here.length;
  }
  // Median: first time the curve drops below 0.5; if it sits exactly at 0.5, the midpoint to the next drop.
  let median = Infinity;
  const ev = steps.filter((s) => s.events > 0);
  for (let i = 0; i < ev.length; i++) {
    if (Math.abs(ev[i].survival - 0.5) < 1e-12) {
      median = i + 1 < ev.length ? (ev[i].time + ev[i + 1].time) / 2 : ev[i].time;
      break;
    }
    if (ev[i].survival < 0.5) {
      median = ev[i].time;
      break;
    }
  }
  return { n: subjects.length, events: subjects.filter((s) => s.event).length, steps, median };
}

export interface SurvivalComparison {
  chi2: number;
  df: number;
  p: number;
  observed: number[];
  expected: number[];
  /** Score (observed − expected, weighted) and its covariance, for trend tests. */
  U: number[];
  V: number[][];
}

/** Solve a small symmetric system by Gaussian elimination. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Weighted log-rank family. weight 'logrank' = 1 (Mantel-Cox); 'gehan' = number at risk
 * (Gehan-Breslow-Wilcoxon).
 */
export function compareSurvival(groups: readonly (readonly Subject[])[], weight: 'logrank' | 'gehan' = 'logrank'): SurvivalComparison {
  const k = groups.length;
  if (k < 2) throw new Error('Compare at least two groups.');
  const all = groups.flatMap((g, gi) => g.map((s) => ({ ...s, g: gi })));
  const times = [...new Set(all.filter((s) => s.event).map((s) => s.time))].sort((a, b) => a - b);
  const O = new Array<number>(k).fill(0);
  const E = new Array<number>(k).fill(0);
  const U = new Array<number>(k).fill(0);
  const V = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const t of times) {
    const n = groups.map((g) => g.filter((s) => s.time >= t).length);
    const d = groups.map((g) => g.filter((s) => s.time === t && s.event).length);
    const N = n.reduce((a, b) => a + b, 0);
    const D = d.reduce((a, b) => a + b, 0);
    if (N === 0) continue;
    const w = weight === 'gehan' ? N : 1;
    for (let i = 0; i < k; i++) {
      const e = (D * n[i]) / N;
      O[i] += d[i];
      E[i] += e;
      U[i] += w * (d[i] - e);
      if (N > 1)
        for (let j = 0; j < k; j++) {
          const v = (D * (N - D)) / (N * N * (N - 1));
          V[i][j] += w * w * v * (i === j ? n[i] * (N - n[i]) : -n[i] * n[j]);
        }
    }
  }
  // Drop the last group (the covariance matrix is singular).
  const Ur = U.slice(0, k - 1);
  const Vr = V.slice(0, k - 1).map((r) => r.slice(0, k - 1));
  const x = solve(Vr, Ur);
  const chi2 = Ur.reduce((s, u, i) => s + u * x[i], 0);
  return { chi2, df: k - 1, p: chiSqUpper(chi2, k - 1), observed: O, expected: E, U, V };
}

/**
 * Log-rank test for trend (Collett, Modelling Survival Data in Medical Research, 3rd ed.,
 * 2015, section 2.6): groups in order, scored 1, 2, 3 and so on. χ² = (Σ w·U)² / wᵀVw, 1 df.
 */
export function logrankTrend(groups: readonly (readonly Subject[])[]): { chi2: number; p: number } {
  const r = compareSurvival(groups);
  const w = groups.map((_, i) => i + 1);
  const num = w.reduce((a, wi, i) => a + wi * r.U[i], 0);
  let den = 0;
  for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) den += w[i] * w[j] * r.V[i][j];
  const chi2 = den > 0 ? (num * num) / den : 0;
  return { chi2, p: chiSqUpper(chi2, 1) };
}

/** Mantel-Haenszel hazard ratio of group a relative to group b, with its confidence interval. */
export function hazardRatio(a: readonly Subject[], b: readonly Subject[], confidence = 0.95) {
  const r = compareSurvival([a, b]);
  // Variance of O − E for group a under the log-rank test.
  const times = [...new Set([...a, ...b].filter((s) => s.event).map((s) => s.time))];
  let V = 0;
  for (const t of times) {
    const n1 = a.filter((s) => s.time >= t).length;
    const n2 = b.filter((s) => s.time >= t).length;
    const N = n1 + n2;
    const D = [...a, ...b].filter((s) => s.time === t && s.event).length;
    if (N > 1) V += (D * (N - D) * n1 * n2) / (N * N * (N - 1));
  }
  const L = (r.observed[0] - r.expected[0]) / V;
  const z = qnorm(1 - (1 - confidence) / 2);
  const lr = r.observed[0] / r.expected[0] / (r.observed[1] / r.expected[1]);
  const seLr = Math.sqrt(1 / r.expected[0] + 1 / r.expected[1]);
  return {
    mantelHaenszel: Math.exp(L),
    ciLow: Math.exp(L - z / Math.sqrt(V)),
    ciHigh: Math.exp(L + z / Math.sqrt(V)),
    logrank: lr,
    // Log-rank method CI: SE of ln(HR) = sqrt(1/E1 + 1/E2) (Berry, Kitchin & Mock 1991).
    lrLow: Math.exp(Math.log(lr) - z * seLr),
    lrHigh: Math.exp(Math.log(lr) + z * seLr),
  };
}

export interface SurvivalAt {
  time: number;
  survival: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  atRisk: number;
}

/**
 * Kaplan-Meier survival at chosen times, with the Greenwood SE and the log-log ("exponential
 * Greenwood") confidence interval (Kalbfleisch & Prentice 1980, The Statistical Analysis of
 * Failure Time Data, §1.3), which stays inside 0-1.
 */
export function survivalAt(subjects: readonly Subject[], curve: KMCurve, times: readonly number[], confidence = 0.95): SurvivalAt[] {
  const z = qnorm(1 - (1 - confidence) / 2);
  const last = Math.max(...subjects.map((s) => s.time));
  return times.map((time) => {
    let S = 1;
    let se = 0;
    for (const st of curve.steps) {
      if (st.time > time) break;
      S = st.survival;
      se = st.se;
    }
    const atRisk = subjects.filter((s) => s.time >= time).length;
    if (time > last) return { time, survival: NaN, se: NaN, ciLow: NaN, ciHigh: NaN, atRisk };
    let ciLow = NaN;
    let ciHigh = NaN;
    if (S > 0 && S < 1 && se > 0) {
      const sl = se / (S * Math.abs(Math.log(S)));
      ciLow = S ** Math.exp(z * sl);
      ciHigh = S ** Math.exp(-z * sl);
    } else if (S === 1) {
      ciLow = ciHigh = 1;
    } else if (S === 0) {
      ciLow = ciHigh = 0;
    }
    return { time, survival: S, se, ciLow, ciHigh, atRisk };
  });
}
