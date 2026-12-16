/**
 * Two-way repeated-measures ANOVA, sphericity assumed.
 *
 * Mixed (split-plot) design: subjects belong to one level of the between-subjects
 * factor and are measured at every level of the within-subjects factor. Sums of squares
 * follow the classical split-plot partition (Kirk, Experimental Design, 4th ed., 2013,
 * ch. 12; Maxwell & Delaney, Designing Experiments and Analyzing Data, 2nd ed., 2004,
 * ch. 12), which allows unequal numbers of subjects per group as long as every subject
 * is complete.
 *
 * Both factors repeated: every subject is measured in every cell; each effect is tested
 * against its own subject interaction (Maxwell & Delaney, ch. 12).
 */
import { mean } from "./descriptive";
import { fUpper } from "./distributions";

export interface RMTerm {
  name: string;
  ss: number;
  df: number;
  ms: number;
  /** Absent for error terms. */
  F?: number;
  p?: number;
  /** The error term this effect is tested against. */
  errorName?: string;
  dfError?: number;
}

export interface MixedResult {
  kind: "mixed";
  groups: number;
  levels: number;
  subjectsPerGroup: number[];
  terms: RMTerm[];
  ssTotal: number;
  /** Cell means [group][level] and their subject counts. */
  means: number[][];
  msSubjects: number;
  dfSubjects: number;
  msError: number;
  dfError: number;
  /** Complete subjects used: data[group][subject][level]. */
  data: number[][][];
}

export interface BothRMResult {
  kind: "both";
  rows: number;
  cols: number;
  subjects: number;
  terms: RMTerm[];
  ssTotal: number;
  means: number[][];
  /** Complete subjects used: data[subject][row][col]. */
  data: number[][][];
}

const sq = (x: number) => x * x;

/** data[group][subject][level]; subjects with a missing value must already be removed. */
export function mixedAnova(data: number[][][]): MixedResult {
  const g = data.length;
  const w = data.find((s) => s.length)?.[0]?.length ?? 0;
  const ns = data.map((s) => s.length);
  const N = ns.reduce((a, b) => a + b, 0);
  if (g < 2 || w < 2)
    throw new Error(
      "Repeated-measures two-way ANOVA needs at least two levels of each factor.",
    );
  if (ns.some((n) => n < 1))
    throw new Error(
      "Every group needs at least one subject with a value at every level.",
    );
  if (N - g < 1)
    throw new Error(
      "Not enough subjects to estimate the variation between subjects.",
    );
  const all = data.flat(2);
  const grand = mean(all);
  const ssTotal = all.reduce((s, v) => s + sq(v - grand), 0);
  const groupMean = data.map((s) => mean(s.flat()));
  const levelMean = Array.from({ length: w }, (_, j) =>
    mean(data.flatMap((s) => s.map((subj) => subj[j]))),
  );
  const cellMean = data.map((s) =>
    Array.from({ length: w }, (_, j) => mean(s.map((subj) => subj[j]))),
  );
  const ssB = data.reduce(
    (acc, _s, i) => acc + ns[i] * w * sq(groupMean[i] - grand),
    0,
  );
  const ssS = data.reduce(
    (acc, s, i) =>
      acc + s.reduce((a, subj) => a + w * sq(mean(subj) - groupMean[i]), 0),
    0,
  );
  const ssW = levelMean.reduce((acc, m) => acc + N * sq(m - grand), 0);
  const ssCells = cellMean.reduce(
    (acc, row, i) => acc + row.reduce((a, m) => a + ns[i] * sq(m - grand), 0),
    0,
  );
  const ssBW = ssCells - ssB - ssW;
  const ssE = ssTotal - ssB - ssS - ssW - ssBW;
  const dfB = g - 1;
  const dfS = N - g;
  const dfW = w - 1;
  const dfBW = dfB * dfW;
  const dfE = dfS * dfW;
  const msS = ssS / dfS;
  const msE = ssE / dfE;
  const eff = (
    name: string,
    ss: number,
    df: number,
    msErr: number,
    dfErr: number,
    errorName: string,
  ): RMTerm => {
    const F = ss / df / msErr;
    return {
      name,
      ss,
      df,
      ms: ss / df,
      F,
      p: fUpper(F, df, dfErr),
      errorName,
      dfError: dfErr,
    };
  };
  return {
    kind: "mixed",
    groups: g,
    levels: w,
    subjectsPerGroup: ns,
    terms: [
      eff("Interaction", ssBW, dfBW, msE, dfE, "Residual"),
      eff("Within-subjects factor", ssW, dfW, msE, dfE, "Residual"),
      eff("Between-subjects factor", ssB, dfB, msS, dfS, "Subjects"),
      { name: "Subjects", ss: ssS, df: dfS, ms: msS },
      { name: "Residual", ss: ssE, df: dfE, ms: msE },
    ],
    ssTotal,
    means: cellMean,
    msSubjects: msS,
    dfSubjects: dfS,
    msError: msE,
    dfError: dfE,
    data,
  };
}

/** data[subject][row][col]: every subject measured in every cell. */
export function bothRMAnova(data: number[][][]): BothRMResult {
  const n = data.length;
  const R = data[0]?.length ?? 0;
  const C = data[0]?.[0]?.length ?? 0;
  if (R < 2 || C < 2)
    throw new Error(
      "Repeated-measures two-way ANOVA needs at least two rows and two columns.",
    );
  if (n < 2)
    throw new Error(
      "Repeated-measures two-way ANOVA needs at least two subjects with a value in every cell.",
    );
  const all = data.flat(2);
  const grand = mean(all);
  const ssTotal = all.reduce((s, v) => s + sq(v - grand), 0);
  const A = Array.from({ length: R }, (_, i) =>
    mean(data.flatMap((s) => s[i])),
  );
  const B = Array.from({ length: C }, (_, j) =>
    mean(data.flatMap((s) => s.map((r) => r[j]))),
  );
  const S = data.map((s) => mean(s.flat()));
  const AB = Array.from({ length: R }, (_, i) =>
    Array.from({ length: C }, (_, j) => mean(data.map((s) => s[i][j]))),
  );
  const AS = data.map((s) => s.map((r) => mean(r)));
  const BS = data.map((s) =>
    Array.from({ length: C }, (_, j) => mean(s.map((r) => r[j]))),
  );
  const ssA = n * C * A.reduce((a, m) => a + sq(m - grand), 0);
  const ssB = n * R * B.reduce((a, m) => a + sq(m - grand), 0);
  const ssS = R * C * S.reduce((a, m) => a + sq(m - grand), 0);
  let ssAB = 0;
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) ssAB += n * sq(AB[i][j] - A[i] - B[j] + grand);
  let ssAS = 0;
  let ssBS = 0;
  data.forEach((_, k) => {
    for (let i = 0; i < R; i++) ssAS += C * sq(AS[k][i] - A[i] - S[k] + grand);
    for (let j = 0; j < C; j++) ssBS += R * sq(BS[k][j] - B[j] - S[k] + grand);
  });
  const ssABS = ssTotal - ssA - ssB - ssS - ssAB - ssAS - ssBS;
  const dfA = R - 1;
  const dfB = C - 1;
  const dfS = n - 1;
  const dfAB = dfA * dfB;
  const dfAS = dfA * dfS;
  const dfBS = dfB * dfS;
  const dfABS = dfA * dfB * dfS;
  const eff = (
    name: string,
    ss: number,
    df: number,
    ssE: number,
    dfE: number,
    errorName: string,
  ): RMTerm => {
    const F = ss / df / (ssE / dfE);
    return {
      name,
      ss,
      df,
      ms: ss / df,
      F,
      p: fUpper(F, df, dfE),
      errorName,
      dfError: dfE,
    };
  };
  return {
    kind: "both",
    rows: R,
    cols: C,
    subjects: n,
    terms: [
      eff("Interaction", ssAB, dfAB, ssABS, dfABS, "Interaction × Subjects"),
      eff("Row Factor", ssA, dfA, ssAS, dfAS, "Row Factor × Subjects"),
      eff("Column Factor", ssB, dfB, ssBS, dfBS, "Column Factor × Subjects"),
      { name: "Subjects", ss: ssS, df: dfS, ms: ssS / dfS },
      { name: "Row Factor × Subjects", ss: ssAS, df: dfAS, ms: ssAS / dfAS },
      { name: "Column Factor × Subjects", ss: ssBS, df: dfBS, ms: ssBS / dfBS },
      {
        name: "Interaction × Subjects",
        ss: ssABS,
        df: dfABS,
        ms: ssABS / dfABS,
      },
    ],
    ssTotal,
    means: AB,
    data,
  };
}

/**
 * Pooled within-cell mean square for comparing groups of different subjects at one level
 * of the repeated factor, with Satterthwaite degrees of freedom (Maxwell & Delaney 2004,
 * ch. 12, simple effects of the between-subjects factor).
 */
export function withinCellError(r: MixedResult): { ms: number; df: number } {
  const w = r.levels;
  const a = r.msSubjects;
  const b = (w - 1) * r.msError;
  const ms = (a + b) / w;
  const df = sq(a + b) / (sq(a) / r.dfSubjects + sq(b) / r.dfError);
  return { ms, df };
}
