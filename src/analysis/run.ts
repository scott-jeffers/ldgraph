import { gaugeAnalysis, spcAnalysis } from "./spc";
import { stabilityAnalysis } from "./stability";
import { describeExtra, type DescriptiveExtra } from "../stats/descriptiveExtra";
import { pAdjustAnalysis } from "./padjust";
import { anovaEffects, cohenDPaired, cohenDUnpaired, cohenDWelch, rmEffects, type DEffect } from "../stats/effectSize";
import { anova3Analysis, blandAltmanAnalysis, gofAnalysis, outliers, rocAnalysis, rowStats } from "./column3";
import { glmAnalysis } from "./glm";
import { clusterAnalysis } from "./cluster";
import { doeAnalysis } from "./doe";
import { coxAnalysis, demingAnalysis, logisticAnalysis, multiRegAnalysis, pcaAnalysis, poissonAnalysis } from "./regress";
import { runsTest } from "../stats/runs";
import { cmhAnalysis, distFitAnalysis, equivalenceAnalysis, kappaAnalysis } from "./extras";
import { mixedRM } from "../stats/mixedRM";
import { compareRegressions } from "../stats/regressionCompare";
import type { Analysis, DataTable, YFormat } from "../model/types";
import { flatValues } from "../model/factory";
import { expandSummary, isSummary, Y_FORMATS } from "../model/summary";
import { ANALYSES, analysisDef } from "./registry";
import { KINDS } from "../model/kinds";
import { twoWay } from "./twoway";
import { frequency, oneSample } from "./column2";
import { contingency, fraction, multiT, nested, survival } from "./tables";
import {
  auc,
  correlation,
  interpolate,
  nonlin,
  nonparam,
  normality,
} from "./more";
import { label, pEq, sig, type AnalysisOutput, type KVRow } from "./output";
export type {
  AnalysisOutput,
  KVRow,
  ResultTab,
  Comparison,
  Curve,
} from "./output";
import { describe } from "../stats/descriptive";
import { tTest } from "../stats/ttest";
import { oneWayAnova } from "../stats/anova";
import { rmAnova } from "../stats/anovaRM";
import {
  pairsFor,
  postHoc,
  POSTHOC_NAMES,
  type CompareFamily,
  type PairInput,
  type PostHocMethod,
} from "../stats/posthoc";
import { clean, ss, variance } from "../stats/descriptive";
import { brownForsytheAnova, welchAnova, welchPair } from "../stats/moreTests";
import {
  linearRegression,
  regressionBand,
  type LinearRegressionResult,
} from "../stats/regression";
import { fmt, fmtDf, formatP, pStars } from "../stats/format";
import { excludedCount, withoutExcluded } from "../model/edit";

/**
 * Run an analysis. Excluded values are left out (they become blanks), and the
 * first results tab says how many there were.
 */
export function runAnalysis(
  a: Analysis,
  t: DataTable | undefined,
): AnalysisOutput {
  const n = t ? excludedCount(t) : 0;
  if (!t || !n) return runIncluded(a, t);
  const out = runIncluded(a, withoutExcluded(t));
  if (out.tabs[0])
    out.tabs[0] = {
      ...out.tabs[0],
      rows: [
        {
          label: "Excluded values",
          value: `${n}, left out of this analysis`,
          ...(out.tabs[0].columns ? { values: [`${n}, left out of this analysis`] } : {}),
        },
        ...out.tabs[0].rows,
      ],
    };
  return out;
}

function runIncluded(
  a: Analysis,
  t: DataTable | undefined,
): AnalysisOutput {
  if (!t)
    return { tabs: [], error: "The data table for this analysis was deleted." };
  // A table whose type was changed: the analysis waits until the table fits it again.
  if (!ANALYSES.some((d) => d.type === a.type && d.tables.includes(t.kind)))
    return { tabs: [], error: `Paused: this analysis needs a ${analysisDef(a.type).tables.map((k) => KINDS[k].name).join(" or ")} table, and ${t.name} is now a ${KINDS[t.kind].name} table. Change the table type back, or analyze the table again.` };
  if (!isSummary(t)) return runRaw(a, t);
  // Summary data: analyses that only need means, SDs and n run on values that reproduce them exactly.
  const def = analysisDef(a.type, t.kind);
  const fi = Y_FORMATS[t.yFormat as Exclude<YFormat, "replicates">];
  if (def.rawOnly)
    return {
      tabs: [],
      error: `${def.name} needs the individual values. This table holds ${fi.label.toLowerCase()}.`,
    };
  if (a.options.unequalVar && a.type === "anova1")
    return {
      tabs: [],
      error:
        "Welch's ANOVA needs the individual values. This table holds summary data, so assume equal SDs.",
    };
  if (a.options.paired && a.type === "anova1")
    return {
      tabs: [],
      error:
        "Repeated-measures ANOVA needs each subject's values. This table holds summary data, so turn off matching.",
    };
  if (a.type === "anova2" && (a.options.rm2 ?? "none") !== "none")
    return {
      tabs: [],
      error:
        "Repeated-measures two-way ANOVA needs each subject's values. This table holds summary data, so choose no matching.",
    };
  if (a.options.tKind === "paired" && a.type === "ttest")
    return {
      tabs: [],
      error:
        "A paired t test needs the individual pairs of values. This table holds summary data, so choose an unpaired or Welch t test.",
    };
  const needsN = ["ttest", "anova1", "anova2", "multit", "auc"].includes(
    a.type,
  );
  if (needsN && !fi.hasN)
    return {
      tabs: [],
      error: `This analysis needs the sample size of each mean. Change the table to a format with n (for example Mean, SD and n) and enter it.`,
    };
  const out = runRaw(a, expandSummary(t));
  if (!out.error) {
    const note = fi.hasN
      ? `Computed from the entered ${fi.subs.join(", ").replace(/, ([^,]*)$/, " and $1")}.`
      : "Fitted to the entered means only; their error values are not used.";
    out.summary = out.summary ? `${out.summary} ${note}` : note;
  }
  return out;
}

function runRaw(a: Analysis, t: DataTable): AnalysisOutput {
  const idx = a.datasetIds
    .map((id) => t.datasets.findIndex((d) => d.id === id))
    .filter((i) => i >= 0);
  try {
    switch (a.type) {
      case "descriptive":
        return descriptive(t, idx);
      case "ttest":
        return ttest(a, t, idx);
      case "anova1":
        return anova(a, t, idx);
      case "linreg":
        return linreg(t, idx);
      case "normality":
        return normality(a, t, idx);
      case "nonparam":
        return nonparam(a, t, idx);
      case "correlation":
        return correlation(a, t, idx);
      case "auc":
        return auc(a, t, idx);
      case "nonlin":
        return nonlin(a, t, idx);
      case "interpolate":
        return interpolate(a, t, idx);
      case "onesample":
        return oneSample(a, t, idx);
      case "frequency":
        return frequency(a, t, idx);
      case "outliers":
        return outliers(a, t, idx);
      case "roc":
        return rocAnalysis(a, t, idx);
      case "blandaltman":
        return blandAltmanAnalysis(a, t, idx);
      case "gof":
        return gofAnalysis(a, t, idx);
      case "padjust":
        return pAdjustAnalysis(a, t, idx);
      case "rowstats":
        return rowStats(a, t, idx);
      case "multireg":
        return multiRegAnalysis(a, t, idx);
      case "logistic":
        return logisticAnalysis(a, t, idx);
      case "spc":
        return spcAnalysis(a, t, idx);
      case "gaugerr":
        return gaugeAnalysis(a, t, idx);
      case "stability":
        return stabilityAnalysis(a, t, idx);
      case "doe":
        return doeAnalysis(a, t, idx);
      case "cluster":
        return clusterAnalysis(a, t, idx);
      case "glm":
        return glmAnalysis(a, t, idx);
      case "poisson":
        return poissonAnalysis(a, t, idx);
      case "pca":
        return pcaAnalysis(a, t, idx);
      case "deming":
        return demingAnalysis(a, t, idx);
      case "cox":
        return coxAnalysis(a, t, idx);
      case "anova3":
        return anova3Analysis(a, t, idx);
      case "equivalence":
        return equivalenceAnalysis(a, t, idx);
      case "distfit":
        return distFitAnalysis(a, t, idx);
      case "kappa":
        return kappaAnalysis(a, t, idx);
      case "cmh":
        return cmhAnalysis(a, t, idx);
      case "transform":
      case "normalize":
        return { tabs: [], error: "This makes a new data table rather than results." };
      case "anova2":
        return twoWay(a, t, idx);
      case "multit":
        return multiT(a, t, idx);
      case "survival":
        return survival(a, t, idx);
      case "contingency":
        return contingency(a, t, idx);
      case "fraction":
        return fraction(t, idx);
      case "nested":
        return nested(t, idx);
    }
  } catch (e) {
    return { tabs: [], error: e instanceof Error ? e.message : String(e) };
  }
}

function descriptive(t: DataTable, idx: number[]): AnalysisOutput {
  const ds = idx.map((i) => describe(flatValues(t.datasets[i])));
  const xs = idx.map((i) => describeExtra(flatValues(t.datasets[i])));
  // A blank cell rather than NaN when a statistic needs positive values or more of them.
  const rowX = (lbl: string, f: (e: DescriptiveExtra) => string): KVRow => ({
    label: lbl,
    values: xs.map((e) => {
      const v = f(e);
      return /NaN/.test(v) ? "—" : v;
    }),
  });
  const row = (lbl: string, f: (d: (typeof ds)[number]) => string): KVRow => ({
    label: lbl,
    values: ds.map(f),
  });
  return {
    tabs: [
      {
        name: "Descriptive statistics",
        columns: idx.map((i) => label(t, i)),
        rows: [
          row("Number of values", (d) => String(d.n)),
          { label: "", section: true },
          row("Minimum", (d) => fmt(d.min)),
          row("25% Percentile", (d) => fmt(d.q1)),
          row("Median", (d) => fmt(d.median)),
          row("75% Percentile", (d) => fmt(d.q3)),
          row("Maximum", (d) => fmt(d.max)),
          { label: "", section: true },
          row("Mean", (d) => fmt(d.mean)),
          row("Std. Deviation", (d) => fmt(d.sd)),
          row("Std. Error of Mean", (d) => fmt(d.sem)),
          { label: "", section: true },
          row("Lower 95% CI of mean", (d) => fmt(d.ciLow)),
          row("Upper 95% CI of mean", (d) => fmt(d.ciHigh)),
          { label: "", section: true },
          row("Coefficient of variation", (d) =>
            Number.isFinite(d.cv) ? `${fmt(d.cv)}%` : "—",
          ),
          row("Sum", (d) => fmt(d.sum)),
          { label: "", section: true },
          rowX("Lower 95% CI of median", (e) => fmt(e.medianCI[0])),
          rowX("Upper 95% CI of median", (e) => fmt(e.medianCI[1])),
          rowX("Actual confidence level of the median CI", (e) =>
            Number.isFinite(e.medianCIConfidence) ? `${fmt(100 * e.medianCIConfidence)}%` : "—",
          ),
          { label: "", section: true },
          rowX("Geometric mean", (e) => fmt(e.geoMean)),
          rowX("Geometric SD factor", (e) => fmt(e.geoSDFactor)),
          rowX("Lower 95% CI of geo. mean", (e) => fmt(e.geoCI[0])),
          rowX("Upper 95% CI of geo. mean", (e) => fmt(e.geoCI[1])),
          rowX("Harmonic mean", (e) => fmt(e.harmonicMean)),
          { label: "", section: true },
          rowX("Skewness", (e) => fmt(e.skewness)),
          rowX("Kurtosis (excess)", (e) => fmt(e.kurtosis)),
        ],
      },
    ],
  };
}

/** Rows for a standardized mean difference and its bias-corrected form. */
function dRows(e: DEffect, ciNote: string): KVRow[] {
  return [
    { label: "Effect size", section: true, values: ["Value", "95% CI"] },
    { label: e.name, values: [fmt(e.d), `${fmt(e.dCI[0])} to ${fmt(e.dCI[1])}`] },
    { label: "Hedges' g (small-sample corrected)", values: [fmt(e.g), `${fmt(e.gCI[0])} to ${fmt(e.gCI[1])}`] },
    { label: "How it was computed", value: ciNote },
  ];
}

function ttest(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2)
    throw new Error("Choose exactly two data sets to compare.");
  const kind = a.options.tKind ?? "unpaired";
  const [ia, ib] = idx;
  const r = tTest(flatValues(t.datasets[ia]), flatValues(t.datasets[ib]), kind);
  const A = label(t, ia);
  const B = label(t, ib);
  const testName =
    kind === "paired"
      ? "Paired t test"
      : kind === "welch"
        ? "Unpaired t test with Welch's correction"
        : "Unpaired t test";
  const rows: KVRow[] = [
    { label: "Table analyzed", value: t.name },
    { label: "Column A", value: A },
    { label: "vs.", value: "vs." },
    { label: "Column B", value: B },
    { label: testName, section: true },
    { label: "P value", value: formatP(r.p) },
    { label: "P value summary", value: pStars(r.p) },
    { label: "Significantly different (P < 0.05)?", value: sig(r.p) },
    { label: "One- or two-tailed P value?", value: "Two-tailed" },
    { label: "t, df", value: `t=${fmt(Math.abs(r.t), 5)}, df=${fmtDf(r.df)}` },
  ];
  if (kind === "paired") {
    rows.push(
      { label: "Number of pairs", value: String(r.pairing!.nPairs) },
      { label: "How big is the difference?", section: true },
      { label: "Mean of differences (B − A)", value: fmt(r.diff) },
      {
        label: "SD of differences",
        value: fmt(r.diffSE * Math.sqrt(r.pairing!.nPairs)),
      },
      { label: "SEM of differences", value: fmt(r.diffSE) },
      {
        label: "95% confidence interval",
        value: `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}`,
      },
      { label: "R squared (partial eta squared)", value: fmt(r.rSquared) },
      { label: "How effective was the pairing?", section: true },
      { label: "Correlation coefficient (r)", value: fmt(r.pairing!.r) },
      { label: "P value (one tailed)", value: formatP(r.pairing!.p) },
      { label: "P value summary", value: pStars(r.pairing!.p) },
      {
        label: "Was the pairing significantly effective?",
        value: sig(r.pairing!.p),
      },
      ...dRows(cohenDPaired(r.t, r.pairing!.nPairs), "Mean difference / SD of differences; CI from the noncentral t"),
    );
  } else {
    rows.push(
      { label: "How big is the difference?", section: true },
      { label: `Mean of ${A}`, value: fmt(r.meanA) },
      { label: `Mean of ${B}`, value: fmt(r.meanB) },
      {
        label: "Difference between means (B − A) ± SEM",
        value: `${fmt(r.diff)} ± ${fmt(r.diffSE)}`,
      },
      {
        label: "95% confidence interval",
        value: `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}`,
      },
      { label: "R squared (eta squared)", value: fmt(r.rSquared) },
      ...(kind === "welch"
        ? dRows(
            cohenDWelch(r.diff, variance(clean(flatValues(t.datasets[ia]))), variance(clean(flatValues(t.datasets[ib]))), r.nA, r.nB),
            "Difference / root mean of the two variances; Bonett (2008) CI",
          )
        : dRows(cohenDUnpaired(r.t, r.nA, r.nB), "Difference / pooled SD; CI from the noncentral t")),
      { label: "F test to compare variances", section: true },
      {
        label: "F, DFn, Dfd",
        value: `${fmt(r.fTest!.F)}, ${r.fTest!.dfn}, ${r.fTest!.dfd}`,
      },
      { label: "P value", value: formatP(r.fTest!.p) },
      { label: "P value summary", value: pStars(r.fTest!.p) },
      { label: "Significantly different (P < 0.05)?", value: sig(r.fTest!.p) },
      { label: "Data analyzed", section: true },
      { label: "Sample size, column A", value: String(r.nA) },
      { label: "Sample size, column B", value: String(r.nB) },
    );
  }
  const verb =
    r.p < 0.05 ? "differ significantly" : "do not differ significantly";
  return {
    tabs: [{ name: "Table of results", rows }],
    comparisons: [{ a: ia, b: ib, p: r.p }],
    summary: `${A} and ${B} ${verb} (${testName.toLowerCase()}, P ${formatP(r.p).startsWith("<") ? formatP(r.p) : "= " + formatP(r.p)}).`,
  };
}

function anova(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error("Choose at least two data sets.");
  const o = a.options;
  const names = idx.map((i) => label(t, i));
  const k = idx.length;
  const family: CompareFamily = o.family ?? "all";
  const control = Math.min(k - 1, Math.max(0, o.control ?? 0));
  let method: PostHocMethod =
    o.postHoc ?? (family === "control" ? "dunnett" : "tukey");
  if (family === "all" && method === "dunnett") method = "tukey";
  if (family === "control" && method === "tukey") method = "dunnett";
  const pairs = pairsFor(k, family, control);
  const main: KVRow[] = [
    { label: "Table analyzed", value: t.name },
    { label: "Data sets analyzed", value: names.join(", ") },
  ];
  let inputs: PairInput[];
  let lambdas: number[];
  let means: number[];
  let ns: number[];
  let pMain: number;
  let test: string;
  const rmRows = o.paired
    ? Array.from({ length: Math.max(...idx.map((i) => t.datasets[i].values.length)) }, (_, r) => idx.map((i) => flatCell(t, i, r)))
    : [];
  const hasGaps = rmRows.some((row) => row.some((v) => v == null) && row.some((v) => v != null));
  if (o.paired && hasGaps) {
    // Missing values: fit a mixed-effects model instead of dropping incomplete subjects.
    const r = mixedRM(rmRows);
    means = r.means;
    ns = idx.map((_, j) => rmRows.filter((row) => row[j] != null).length);
    pMain = r.p;
    test = "mixed-effects model";
    main.push(
      { label: "Mixed-effects model (REML)", section: true },
      { label: "Why a mixed model?", value: "Some subjects have missing values, so none are left out" },
      { label: "Fixed effect (treatment)", section: true },
      { label: "F (DFn, DFd)", value: `${fmt(r.F)} (${r.dfn}, ${r.dfd})` },
      { label: "P value", value: formatP(r.p) },
      { label: "P value summary", value: pStars(r.p) },
      { label: "Statistically significant (P < 0.05)?", value: sig(r.p) },
      { label: "Random effects", section: true, values: ["SD", "Variance"] },
      { label: "Subject", values: [fmt(Math.sqrt(r.sigma2Subject)), fmt(r.sigma2Subject)] },
      { label: "Residual", values: [fmt(Math.sqrt(r.sigma2)), fmt(r.sigma2)] },
      { label: "Data summary", section: true },
      { label: "Number of treatments (columns)", value: String(k) },
      { label: "Number of subjects (rows)", value: String(r.subjects) },
      { label: "Number of missing values", value: String(rmRows.filter((row) => row.some((v) => v != null)).reduce((a, row) => a + row.filter((v) => v == null).length, 0)) },
      { label: "Method", value: "REML; Wald F with between-within denominator df" },
    );
    inputs = pairs.map(([i, j]) => ({
      a: i,
      b: j,
      diff: r.means[i] - r.means[j],
      se: Math.sqrt(r.cov[i][i] + r.cov[j][j] - 2 * r.cov[i][j]),
      df: r.dfd,
    }));
    lambdas = pairs.map(() => Math.SQRT1_2);
  } else if (o.paired) {
    const rows = rmRows;
    const r = rmAnova(rows, !!o.sphericity);
    means = r.means;
    ns = means.map(() => r.subjects);
    pMain = r.p;
    test = "repeated-measures one-way ANOVA";
    main.push(
      { label: "Repeated measures ANOVA summary", section: true },
      {
        label: "Assume sphericity (equal variability of differences)?",
        value: r.sphericity ? "Yes" : "No",
      },
      { label: "F", value: fmt(r.F) },
      { label: "P value", value: formatP(r.p) },
      { label: "P value summary", value: pStars(r.p) },
      { label: "Statistically significant (P < 0.05)?", value: sig(r.p) },
      { label: "Geisser-Greenhouse's epsilon", value: fmt(r.epsilon) },
      { label: "R squared", value: fmt(r.rSquared) },
      ...(() => {
        const e = rmEffects(r.treatment.ss, r.subjectsRow.ss, r.residual.ss);
        return [
          { label: "Partial eta squared", value: fmt(e.partialEta2) },
          { label: "Generalized eta squared", value: fmt(e.generalizedEta2) },
        ];
      })(),
      { label: "Was the matching effective?", section: true },
      { label: "F", value: fmt(r.subjectF) },
      { label: "P value", value: formatP(r.subjectP) },
      { label: "P value summary", value: pStars(r.subjectP) },
      {
        label: "Is there significant matching (P < 0.05)?",
        value: sig(r.subjectP),
      },
      {
        label: "ANOVA table",
        section: true,
        values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value"],
      },
      {
        label: "Treatment (between columns)",
        values: [
          fmt(r.treatment.ss),
          String(r.treatment.df),
          fmt(r.treatment.ms),
          `F (${fmtDf(r.dfn)}, ${fmtDf(r.dfd)}) = ${fmt(r.F)}`,
          pEq(r.p),
        ],
      },
      {
        label: "Individual (between rows)",
        values: [
          fmt(r.subjectsRow.ss),
          String(r.subjectsRow.df),
          fmt(r.subjectsRow.ms),
          `F (${r.subjectsRow.df}, ${r.residual.df}) = ${fmt(r.subjectF)}`,
          pEq(r.subjectP),
        ],
      },
      {
        label: "Residual (random)",
        values: [
          fmt(r.residual.ss),
          String(r.residual.df),
          fmt(r.residual.ms),
          "",
          "",
        ],
      },
      {
        label: "Total",
        values: [fmt(r.total.ss), String(r.total.df), "", "", ""],
      },
      { label: "Data summary", section: true },
      { label: "Number of treatments (columns)", value: String(k) },
      { label: "Number of subjects (rows)", value: String(r.subjects) },
    );
    // Without sphericity, each comparison uses only its own two columns (paired differences, n − 1 df).
    inputs = pairs.map(([i, j]) => {
      const d = r.data.map((row) => row[i] - row[j]);
      const se = r.sphericity
        ? Math.sqrt((2 * r.residual.ms) / r.subjects)
        : Math.sqrt(ss(d) / (d.length - 1) / d.length);
      return {
        a: i,
        b: j,
        diff: r.means[i] - r.means[j],
        se,
        df: r.sphericity ? r.residual.df : r.subjects - 1,
      };
    });
    lambdas = pairs.map(() => Math.SQRT1_2);
  } else if (o.unequalVar) {
    // Welch's ANOVA headlines; the Brown-Forsythe means test is shown beside it. Comparisons
    // use each pair's own Welch SE and df: Games-Howell for all pairs, Dunnett's T3 otherwise.
    const groups = idx.map((i) => clean(flatValues(t.datasets[i])));
    const ord = oneWayAnova(groups);
    const w = welchAnova(groups);
    const bf = brownForsytheAnova(groups);
    means = ord.groups.map((g) => g.mean);
    ns = ord.groups.map((g) => g.n);
    pMain = w.p;
    test = "Welch's ANOVA";
    if (method === "tukey") method = "games-howell";
    if (method === "dunnett") method = "dunnett-t3";
    const testRows = (name: string, r: { F: number; dfn: number; dfd: number; p: number }): KVRow[] => [
      { label: name, section: true },
      { label: "F*", value: fmt(r.F) },
      { label: "DFn, DFd", value: `${fmtDf(r.dfn)}, ${fmtDf(r.dfd)}` },
      { label: "P value", value: formatP(r.p) },
      { label: "P value summary", value: pStars(r.p) },
      { label: "Significant diff. among means (P < 0.05)?", value: sig(r.p) },
    ];
    main.push(
      { label: "Assume equal SDs?", value: "No" },
      ...testRows("Welch's ANOVA test", w),
      ...testRows("Brown-Forsythe ANOVA test", bf),
      { label: "Brown-Forsythe test for equal SDs", section: true },
      { label: "F (DFn, DFd)", value: `${fmt(ord.brownForsythe.F)} (${ord.brownForsythe.dfn}, ${ord.brownForsythe.dfd})` },
      { label: "P value", value: formatP(ord.brownForsythe.p) },
      { label: "Are SDs significantly different (P < 0.05)?", value: sig(ord.brownForsythe.p) },
      { label: "Levene's test for equal SDs", section: true },
      { label: "F (DFn, DFd)", value: `${fmt(ord.levene.F)} (${ord.levene.dfn}, ${ord.levene.dfd})` },
      { label: "P value", value: formatP(ord.levene.p) },
      { label: "Are SDs significantly different (P < 0.05)?", value: sig(ord.levene.p) },
      { label: "Data summary", section: true },
      { label: "Number of treatments (columns)", value: String(k) },
      { label: "Number of values (total)", value: String(ns.reduce((a, b) => a + b, 0)) },
    );
    inputs = pairs.map(([i, j]) => ({ a: i, b: j, ...welchPair(groups[i], groups[j]) }));
    lambdas = pairs.map(() => 0);
  } else {
    const r = oneWayAnova(idx.map((i) => flatValues(t.datasets[i])));
    means = r.groups.map((g) => g.mean);
    ns = r.groups.map((g) => g.n);
    pMain = r.p;
    test = "one-way ANOVA";
    main.push(
      { label: "ANOVA summary", section: true },
      { label: "F", value: fmt(r.F) },
      { label: "P value", value: formatP(r.p) },
      { label: "P value summary", value: pStars(r.p) },
      { label: "Significant diff. among means (P < 0.05)?", value: sig(r.p) },
      { label: "R squared", value: fmt(r.rSquared) },
      ...(() => {
        const e = anovaEffects(r.between.ss, r.between.df, r.within.ss, r.within.df);
        return [
          { label: "Omega squared (less biased than R squared)", value: fmt(e.omega2) },
          { label: "Cohen's f", value: fmt(e.f) },
        ];
      })(),
      { label: "Brown-Forsythe test", section: true },
      {
        label: "F (DFn, DFd)",
        value: `${fmt(r.brownForsythe.F)} (${r.brownForsythe.dfn}, ${r.brownForsythe.dfd})`,
      },
      { label: "P value", value: formatP(r.brownForsythe.p) },
      { label: "P value summary", value: pStars(r.brownForsythe.p) },
      {
        label: "Are SDs significantly different (P < 0.05)?",
        value: sig(r.brownForsythe.p),
      },
      { label: "Levene's test", section: true },
      {
        label: "F (DFn, DFd)",
        value: `${fmt(r.levene.F)} (${r.levene.dfn}, ${r.levene.dfd})`,
      },
      { label: "P value", value: formatP(r.levene.p) },
      { label: "P value summary", value: pStars(r.levene.p) },
      {
        label: "Are SDs significantly different (P < 0.05)?",
        value: sig(r.levene.p),
      },
    );
    if (r.bartlett) {
      main.push(
        { label: "Bartlett's test", section: true },
        {
          label: "Bartlett's statistic (corrected)",
          value: fmt(r.bartlett.chi2),
        },
        { label: "P value", value: formatP(r.bartlett.p) },
        { label: "P value summary", value: pStars(r.bartlett.p) },
        {
          label: "Are SDs significantly different (P < 0.05)?",
          value: sig(r.bartlett.p),
        },
      );
    }
    main.push(
      {
        label: "ANOVA table",
        section: true,
        values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value"],
      },
      {
        label: "Treatment (between columns)",
        values: [
          fmt(r.between.ss),
          String(r.between.df),
          fmt(r.between.ms),
          `F (${r.between.df}, ${r.within.df}) = ${fmt(r.F)}`,
          pEq(r.p),
        ],
      },
      {
        label: "Residual (within columns)",
        values: [
          fmt(r.within.ss),
          String(r.within.df),
          fmt(r.within.ms),
          "",
          "",
        ],
      },
      {
        label: "Total",
        values: [fmt(r.total.ss), String(r.total.df), "", "", ""],
      },
      { label: "Data summary", section: true },
      { label: "Number of treatments (columns)", value: String(k) },
      {
        label: "Number of values (total)",
        value: String(r.groups.reduce((sum, g) => sum + g.n, 0)),
      },
    );
    inputs = pairs.map(([i, j]) => ({
      a: i,
      b: j,
      diff: means[i] - means[j],
      se: Math.sqrt(r.within.ms * (1 / ns[i] + 1 / ns[j])),
      df: r.within.df,
    }));
    lambdas = pairs.map(([, j]) => Math.sqrt(ns[j] / (ns[j] + ns[control])));
  }
  const rows = postHoc(inputs, method, k, 0.95, lambdas);
  const hasCi = method !== "holm-sidak";
  const title = `${POSTHOC_NAMES[method]} multiple comparisons test`;
  const mc: KVRow[] = [
    {
      label: "Compare",
      value:
        family === "control"
          ? `Each mean with ${names[control]} (control)`
          : "Every mean with every other mean",
    },
    {
      label: title,
      section: true,
      values: hasCi
        ? [
            "Mean Diff.",
            "95.00% CI of diff.",
            "Below threshold?",
            "Summary",
            "Adjusted P Value",
          ]
        : ["Mean Diff.", "Below threshold?", "Summary", "Adjusted P Value", ""],
    },
    ...rows.map((c) => ({
      label: `${names[c.a]} vs. ${names[c.b]}`,
      values: hasCi
        ? [
            fmt(c.diff),
            `${fmt(c.ciLow!)} to ${fmt(c.ciHigh!)}`,
            sig(c.p),
            pStars(c.p),
            formatP(c.p),
          ]
        : [fmt(c.diff), sig(c.p), pStars(c.p), formatP(c.p), ""],
    })),
    {
      label: "Test details",
      section: true,
      values: [
        "Mean 1",
        "Mean 2",
        "Mean Diff.",
        "SE of diff.",
        `${rows[0]?.statName ?? "t"}, DF`,
      ],
    },
    ...rows.map((c) => ({
      label: `${names[c.a]} vs. ${names[c.b]}`,
      values: [
        fmt(means[c.a]),
        fmt(means[c.b]),
        fmt(c.diff),
        fmt(c.se),
        `${fmt(c.stat)}, ${fmtDf(c.df)}`,
      ],
    })),
  ];
  if (method === "lsd")
    mc.splice(1, 0, {
      label: "Note",
      value: "Fisher's LSD does not correct P values for multiple comparisons.",
    });
  const nSig = rows.filter((c) => c.p < 0.05).length;
  return {
    tabs: [
      { name: "ANOVA results", rows: main, columns: ["", "", "", "", ""] },
      { name: "Multiple comparisons", rows: mc, columns: ["", "", "", "", ""] },
    ],
    comparisons: rows.map((c) => ({ a: idx[c.a], b: idx[c.b], p: c.p })),
    summary:
      pMain < 0.05
        ? `The means differ significantly (${test}, ${pEq(pMain)}). ${nSig} of ${rows.length} comparisons are significant by ${POSTHOC_NAMES[method]} test.`
        : `No significant difference among the means (${test}, ${pEq(pMain)}).`,
  };
}

/** One value per cell of a column table (the first subcolumn). */
function flatCell(t: DataTable, i: number, r: number): number | null {
  const v = t.datasets[i].values[r]?.[0];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Residuals in X order and the runs test for deviation from a straight line. */
function residualsTab(sets: [number, number][][], fits: LinearRegressionResult[], names: string[]): AnalysisOutput["tabs"][number] {
  const res = sets.map((pts, k) =>
    [...pts].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, r: y - (fits[k].intercept + fits[k].slope * x) })),
  );
  const runs = res.map((r) => runsTest(r.map((v) => v.r)));
  const rows: KVRow[] = [
    { label: "Runs test", section: true },
    { label: "Points above the line", values: runs.map((r) => (r ? String(r.above) : "")) },
    { label: "Points below the line", values: runs.map((r) => (r ? String(r.below) : "")) },
    { label: "Number of runs", values: runs.map((r) => (r ? String(r.runs) : "")) },
    { label: "P value (exact, too few runs)", values: runs.map((r) => (r ? formatP(r.p) : "")) },
    { label: "Deviation from linearity", values: runs.map((r) => (r ? (r.p < 0.05 ? "Significant" : "Not significant") : "Not tested")) },
    { label: "Residuals (Y − line), in order of X", section: true },
  ];
  const longest = Math.max(...res.map((r) => r.length));
  for (let i = 0; i < longest; i++)
    rows.push({ label: String(i + 1), values: res.map((r) => (r[i] ? `${fmt(r[i].r)} at X=${fmt(r[i].x)}` : "")) });
  return { name: "Residuals", columns: names, rows };
}

/** With two or more lines, test whether slopes, then intercepts, differ (Zar 2010, ch. 18). */
function compareLinesTab(sets: [number, number][][]): AnalysisOutput["tabs"] {
  if (sets.length < 2 || sets.some((s) => s.length < 3)) return [];
  const c = compareRegressions(sets);
  const rows: KVRow[] = [
    { label: "Are the slopes equal?", section: true },
    { label: "F (DFn, DFd)", value: `${fmt(c.slopes.F)} (${c.slopes.dfn}, ${c.slopes.dfd})` },
    { label: "P value", value: formatP(c.slopes.p) },
    { label: "Slopes significantly different?", value: c.slopes.p < 0.05 ? "Yes" : "No" },
  ];
  if (c.intercepts) {
    rows.push(
      { label: "Pooled slope", value: fmt(c.pooledSlope) },
      { label: "Are the elevations or intercepts equal?", section: true },
      { label: "F (DFn, DFd)", value: `${fmt(c.intercepts.F)} (${c.intercepts.dfn}, ${c.intercepts.dfd})` },
      { label: "P value", value: formatP(c.intercepts.p) },
      { label: "Intercepts significantly different?", value: c.intercepts.p < 0.05 ? "Yes" : "No" },
    );
  } else {
    rows.push({ label: "Intercepts", value: "Not compared, because the slopes differ" });
  }
  return [{ name: "Compare lines", rows }];
}

function linreg(t: DataTable, idx: number[]): AnalysisOutput {
  const fits: NonNullable<AnalysisOutput["fits"]> = [];
  const allPts: [number, number][][] = [];
  const results = idx.map((i) => {
    const pts: [number, number][] = [];
    t.datasets[i].values.forEach((row, r) => {
      const x = t.x[r];
      if (x === null || x === undefined) return;
      for (const y of row)
        if (y !== null && Number.isFinite(y)) pts.push([x, y]);
    });
    const fit = linearRegression(pts);
    allPts.push(pts);
    fits.push({ datasetIndex: i, fit });
    return fit;
  });
  const row = (
    lbl: string,
    f: (r: LinearRegressionResult) => string,
  ): KVRow => ({ label: lbl, values: results.map(f) });
  return {
    tabs: [
      {
        name: "Table of results",
        columns: idx.map((i) => label(t, i)),
        rows: [
          { label: "Best-fit values", section: true },
          row("Slope", (r) => `${fmt(r.slope)} ± ${fmt(r.slopeSE)}`),
          row(
            "Y-intercept",
            (r) => `${fmt(r.intercept)} ± ${fmt(r.interceptSE)}`,
          ),
          row("X-intercept", (r) => fmt(r.xIntercept)),
          row("1/slope", (r) => fmt(1 / r.slope)),
          { label: "95% Confidence Intervals", section: true },
          row("Slope", (r) => `${fmt(r.slopeCI[0])} to ${fmt(r.slopeCI[1])}`),
          row(
            "Y-intercept",
            (r) => `${fmt(r.interceptCI[0])} to ${fmt(r.interceptCI[1])}`,
          ),
          { label: "Goodness of Fit", section: true },
          row("R squared", (r) => fmt(r.rSquared)),
          row("Sy.x", (r) => fmt(r.syx)),
          { label: "Is slope significantly non-zero?", section: true },
          row("F", (r) => fmt(r.F)),
          row("DFn, DFd", (r) => `${r.dfn}, ${r.dfd}`),
          row("P value", (r) => formatP(r.p)),
          row("Deviation from zero?", (r) =>
            r.p < 0.05 ? "Significant" : "Not significant",
          ),
          { label: "Equation", section: true },
          row(
            "",
            (r) =>
              `Y = ${fmt(r.slope)}*X ${r.intercept < 0 ? "−" : "+"} ${fmt(Math.abs(r.intercept))}`,
          ),
          { label: "Data", section: true },
          row("Number of X values", () =>
            String(t.x.filter((v) => v !== null).length),
          ),
          row("Total number of values", (r) => String(r.n)),
        ],
      },
      residualsTab(allPts, results, idx.map((i) => label(t, i))),
      ...compareLinesTab(allPts),
    ],
    fits,
    curves: fits.map((f) => ({
      datasetIndex: f.datasetIndex,
      f: (x: number) => f.fit.intercept + f.fit.slope * x,
      band: (x: number) => regressionBand(f.fit, x),
      spec: { kind: "line" as const, slope: f.fit.slope, intercept: f.fit.intercept, reg: f.fit },
      label: `Y = ${fmt(f.fit.slope)}X ${f.fit.intercept < 0 ? "−" : "+"} ${fmt(Math.abs(f.fit.intercept))}, R² = ${f.fit.rSquared.toFixed(3)}`,
    })),
  };
}
