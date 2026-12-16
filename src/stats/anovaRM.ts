/**
 * Repeated-measures (matched) one-way ANOVA. Each row is one subject measured under
 * every treatment; rows with a missing value are left out. Reports the Geisser-Greenhouse
 * epsilon and, unless sphericity is assumed, uses it to correct the degrees of freedom.
 */
import { mean, ss } from "./descriptive";
import { fUpper } from "./distributions";
import type { AnovaRow } from "./anova";

export interface RMAnovaResult {
  subjects: number;
  treatments: number;
  means: number[];
  treatment: AnovaRow;
  subjectsRow: AnovaRow;
  residual: AnovaRow;
  total: { ss: number; df: number };
  F: number;
  /** P value with the df actually used (corrected unless sphericity is assumed). */
  p: number;
  dfn: number;
  dfd: number;
  epsilon: number;
  sphericity: boolean;
  /** Matching worked: F and P for subject (row) differences. */
  subjectF: number;
  subjectP: number;
  rSquared: number;
  /** Rows of complete data, [subject][treatment]. */
  data: number[][];
}

export function rmAnova(
  rows: ReadonlyArray<ReadonlyArray<number | null>>,
  assumeSphericity = false,
): RMAnovaResult {
  const data = rows.filter((r) =>
    r.every((v) => typeof v === "number" && Number.isFinite(v)),
  ) as number[][];
  const n = data.length;
  const k = data[0]?.length ?? 0;
  if (k < 2)
    throw new Error("Repeated-measures ANOVA needs at least two data sets.");
  if (n < 2)
    throw new Error(
      "Repeated-measures ANOVA needs at least two rows with a value in every data set.",
    );
  const all = data.flat();
  const grand = mean(all);
  const means = Array.from({ length: k }, (_, j) =>
    mean(data.map((r) => r[j])),
  );
  const subjMeans = data.map((r) => mean(r));
  const sst = ss(all, grand);
  const sstr = n * means.reduce((s, m) => s + (m - grand) ** 2, 0);
  const sss = k * subjMeans.reduce((s, m) => s + (m - grand) ** 2, 0);
  const sse = Math.max(0, sst - sstr - sss);
  const dft = k - 1;
  const dfs = n - 1;
  const dfe = dft * dfs;
  const mstr = sstr / dft;
  const mss = sss / dfs;
  const mse = sse / dfe;
  const F = mstr / mse;
  const epsilon = geisserGreenhouse(data);
  const e = assumeSphericity ? 1 : epsilon;
  const dfn = dft * e;
  const dfd = dfe * e;
  return {
    subjects: n,
    treatments: k,
    means,
    treatment: { ss: sstr, df: dft, ms: mstr },
    subjectsRow: { ss: sss, df: dfs, ms: mss },
    residual: { ss: sse, df: dfe, ms: mse },
    total: { ss: sst, df: n * k - 1 },
    F,
    p: fUpper(F, dfn, dfd),
    dfn,
    dfd,
    epsilon,
    sphericity: assumeSphericity,
    subjectF: mss / mse,
    subjectP: fUpper(mss / mse, dfs, dfe),
    rSquared: sstr / (sstr + sse),
    data,
  };
}

/** Geisser-Greenhouse epsilon from the double-centred covariance matrix of the treatments. */
export function geisserGreenhouse(data: number[][]): number {
  const n = data.length;
  const k = data[0].length;
  if (k < 3) return 1;
  const m = Array.from({ length: k }, (_, j) => mean(data.map((r) => r[j])));
  const S = Array.from({ length: k }, (_, i) =>
    Array.from(
      { length: k },
      (_, j) =>
        data.reduce((s, r) => s + (r[i] - m[i]) * (r[j] - m[j]), 0) / (n - 1),
    ),
  );
  const rowM = S.map((r) => mean(r));
  const all = mean(rowM);
  const D = S.map((r, i) => r.map((v, j) => v - rowM[i] - rowM[j] + all));
  let tr = 0;
  let tr2 = 0;
  for (let i = 0; i < k; i++) {
    tr += D[i][i];
    for (let j = 0; j < k; j++) tr2 += D[i][j] * D[j][i];
  }
  if (!(tr2 > 0)) return 1;
  return Math.min(1, Math.max(1 / (k - 1), (tr * tr) / ((k - 1) * tr2)));
}
