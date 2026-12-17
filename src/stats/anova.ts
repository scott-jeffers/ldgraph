import { clean, mean, median, ss } from './descriptive';
import { chiSqUpper, fUpper, ptukey, qtukey } from './distributions';

export interface AnovaRow {
  ss: number;
  df: number;
  ms: number;
}

export interface TukeyRow {
  a: number;
  b: number;
  /** Mean of group a minus mean of group b. */
  diff: number;
  ciLow: number;
  ciHigh: number;
  q: number;
  p: number;
  se: number;
}

export interface OneWayAnovaResult {
  groups: { n: number; mean: number }[];
  between: AnovaRow;
  within: AnovaRow;
  total: { ss: number; df: number };
  F: number;
  p: number;
  rSquared: number;
  brownForsythe: { F: number; dfn: number; dfd: number; p: number };
  /** Levene's test (Levene 1960): ANOVA on absolute deviations from each group's mean. */
  levene: { F: number; dfn: number; dfd: number; p: number };
  bartlett: { chi2: number; df: number; p: number } | null;
  tukey: TukeyRow[];
}

function anovaCore(groups: number[][]) {
  const all = groups.flat();
  const grand = mean(all);
  const N = all.length;
  const k = groups.length;
  let ssb = 0;
  let ssw = 0;
  for (const g of groups) {
    const m = mean(g);
    ssb += g.length * (m - grand) * (m - grand);
    ssw += ss(g, m);
  }
  const dfb = k - 1;
  const dfw = N - k;
  const msb = ssb / dfb;
  const msw = ssw / dfw;
  const F = msb / msw;
  return { ssb, ssw, dfb, dfw, msb, msw, F, p: fUpper(F, dfb, dfw), sst: ss(all, grand), N, k };
}

export function oneWayAnova(rawGroups: ReadonlyArray<ReadonlyArray<number | null>>, confidence = 0.95): OneWayAnovaResult {
  const groups = rawGroups.map((g) => clean(g));
  if (groups.length < 2) throw new Error('One-way ANOVA needs at least two data sets.');
  if (groups.some((g) => g.length < 1)) throw new Error('Every data set needs at least one value.');
  const core = anovaCore(groups);
  if (core.dfw < 1) throw new Error('Not enough values to estimate the residual variance.');

  // Brown-Forsythe: ANOVA on absolute deviations from each group's median.
  const dev = groups.map((g) => {
    const md = median(g);
    return g.map((x) => Math.abs(x - md));
  });
  const bf = anovaCore(dev);
  const lev = anovaCore(
    groups.map((g) => {
      const m = mean(g);
      return g.map((x) => Math.abs(x - m));
    }),
  );

  // Bartlett's test for equal variances (requires n >= 2 in every group).
  let bartlett: OneWayAnovaResult['bartlett'] = null;
  if (groups.every((g) => g.length >= 2)) {
    const k = groups.length;
    const N = core.N;
    const sp2 = core.msw;
    let sumLog = 0;
    let sumInv = 0;
    for (const g of groups) {
      const ni = g.length;
      sumLog += (ni - 1) * Math.log(ss(g) / (ni - 1));
      sumInv += 1 / (ni - 1);
    }
    const num = (N - k) * Math.log(sp2) - sumLog;
    const den = 1 + (1 / (3 * (k - 1))) * (sumInv - 1 / (N - k));
    const chi2 = num / den;
    bartlett = { chi2, df: k - 1, p: chiSqUpper(chi2, k - 1) };
  }

  // Tukey-Kramer multiple comparisons.
  const means = groups.map((g) => mean(g));
  const qcrit = qtukey(confidence, groups.length, core.dfw);
  const tukey: TukeyRow[] = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const diff = means[i] - means[j];
      const se = Math.sqrt((core.msw / 2) * (1 / groups[i].length + 1 / groups[j].length));
      const q = Math.abs(diff) / se;
      tukey.push({
        a: i,
        b: j,
        diff,
        se,
        q,
        ciLow: diff - qcrit * se,
        ciHigh: diff + qcrit * se,
        p: Math.max(0, Math.min(1, 1 - ptukey(q, groups.length, core.dfw))),
      });
    }
  }

  return {
    groups: groups.map((g, i) => ({ n: g.length, mean: means[i] })),
    between: { ss: core.ssb, df: core.dfb, ms: core.msb },
    within: { ss: core.ssw, df: core.dfw, ms: core.msw },
    total: { ss: core.sst, df: core.N - 1 },
    F: core.F,
    p: core.p,
    rSquared: core.ssb / core.sst,
    brownForsythe: { F: bf.F, dfn: bf.dfb, dfd: bf.dfw, p: bf.p },
    levene: { F: lev.F, dfn: lev.dfb, dfd: lev.dfw, p: lev.p },
    bartlett,
    tukey,
  };
}
