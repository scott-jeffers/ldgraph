/** Equivalence (TOST), distribution fits and tolerance intervals, Cohen's kappa and stratified 2×2 tables. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { clean } from "../stats/descriptive";
import { fmt, fmtDf, formatP, pStars } from "../stats/format";
import { tost } from "../stats/equivalence";
import { cmh, cohensKappa, kappaWords } from "../stats/agreement";
import { DIST_NAMES, fitDistributions, normalTolerance } from "../stats/distfit";
import { label, pEq, sig, type AnalysisOutput, type KVRow } from "./output";
import { usedRowIndexes } from "./tables";

const KIND_NAMES = { unpaired: "Unpaired (equal SDs)", welch: "Welch (unequal SDs)", paired: "Paired" } as const;

export function equivalenceAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error("Choose two data sets.");
  const lo = a.options.eqLow;
  const hi = a.options.eqHigh;
  if (lo === undefined || hi === undefined) throw new Error("Enter the equivalence bounds: the smallest differences that matter, below and above zero.");
  const kind = a.options.tKind ?? "unpaired";
  const [A, B] = idx.map((i) => flatValues(t.datasets[i]));
  const r = tost(A, B, lo, hi, kind);
  const [na, nb] = idx.map((i) => label(t, i));
  const rows: KVRow[] = [
    { label: "Equivalence bounds", section: true },
    { label: "Lower bound", value: fmt(r.low) },
    { label: "Upper bound", value: fmt(r.high) },
    { label: "Test", value: KIND_NAMES[kind] },
    { label: "Difference", section: true },
    { label: `Mean of ${na}`, value: fmt(r.meanA) },
    { label: `Mean of ${nb}`, value: fmt(r.meanB) },
    { label: `Difference (${nb} − ${na})`, value: fmt(r.diff) },
    { label: "SE of difference", value: fmt(r.se) },
    { label: "90% confidence interval", value: `${fmt(r.ci[0])} to ${fmt(r.ci[1])}` },
    { label: "Two one-sided tests", section: true },
    { label: "Difference above the lower bound: t, df", value: `t=${fmt(r.tLow)}, df=${fmtDf(r.df)}` },
    { label: "P value (one-sided)", value: formatP(r.pLow) },
    { label: "Difference below the upper bound: t, df", value: `t=${fmt(r.tHigh)}, df=${fmtDf(r.df)}` },
    { label: "P value (one-sided)", value: formatP(r.pHigh) },
    { label: "Conclusion", section: true },
    { label: "P value (the larger of the two)", value: formatP(r.p) },
    { label: "P value summary", value: pStars(r.p) },
    { label: "Equivalent (P < 0.05)?", value: sig(r.p) },
    { label: "Method", value: "Two one-sided t tests (Schuirmann); equivalent when the 90% CI lies inside the bounds" },
  ];
  return {
    tabs: [{ name: "Equivalence test", rows }],
    summary: r.equivalent
      ? `${na} and ${nb} are equivalent within ${fmt(r.low)} to ${fmt(r.high)} (TOST, ${pEq(r.p)}).`
      : `Equivalence of ${na} and ${nb} within ${fmt(r.low)} to ${fmt(r.high)} is not shown (TOST, ${pEq(r.p)}).`,
  };
}

export function distFitAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const cover = a.options.tolCoverage && a.options.tolCoverage > 0 && a.options.tolCoverage < 1 ? a.options.tolCoverage : 0.95;
  const names = idx.map((i) => label(t, i));
  const res = idx.map((i) => {
    try {
      return fitDistributions(clean(flatValues(t.datasets[i])));
    } catch {
      return null;
    }
  });
  if (res.every((r) => !r)) throw new Error("Fitting a distribution needs at least three values.");
  const order = ["normal", "lognormal", "gamma", "weibull", "exponential"] as const;
  const rows: KVRow[] = [];
  for (const id of order) {
    const fs = res.map((r) => r?.fits.find((f) => f.id === id));
    if (fs.every((f) => !f)) continue;
    rows.push({ label: DIST_NAMES[id], section: true });
    const pnames = fs.find(Boolean)!.params.map((p) => p.name);
    pnames.forEach((pn, k) => rows.push({ label: pn, values: fs.map((f) => (f ? fmt(f.params[k].value) : "")) }));
    rows.push(
      { label: "Log likelihood", values: fs.map((f) => (f ? fmt(f.logLik) : "")) },
      { label: "AICc", values: fs.map((f) => (f && Number.isFinite(f.aicc) ? fmt(f.aicc) : "")) },
      { label: "Akaike weight", values: fs.map((f, j) => (f ? `${fmt(100 * res[j]!.weights[res[j]!.fits.indexOf(f)])}%` : "")) },
    );
  }
  rows.push(
    { label: "Which fits best?", section: true },
    { label: "Lowest AICc", values: res.map((r) => (r ? DIST_NAMES[r.best] : "")) },
    { label: "Number of values", values: res.map((r) => (r ? String(r.n) : "")) },
    { label: "Left out (need every value above zero)", values: res.map((r) => (r && r.skipped.length ? "Lognormal, gamma, Weibull, exponential" : "")) },
    { label: "Method", values: res.map(() => "Maximum likelihood") },
  );
  const tol = idx.map((i) => {
    try {
      return normalTolerance(clean(flatValues(t.datasets[i])), cover, 0.95);
    } catch {
      return null;
    }
  });
  const pct = `${fmt(100 * cover)}%`;
  const tolRows: KVRow[] = [
    { label: "Normal tolerance interval", section: true },
    { label: "Proportion of the population covered", values: tol.map((x) => (x ? pct : "")) },
    { label: "Confidence", values: tol.map((x) => (x ? "95%" : "")) },
    { label: "Tolerance factor k", values: tol.map((x) => (x ? fmt(x.k) : "")) },
    { label: "Lower limit", values: tol.map((x) => (x ? fmt(x.low) : "")) },
    { label: "Upper limit", values: tol.map((x) => (x ? fmt(x.high) : "")) },
    { label: "Method", values: tol.map((x) => (x ? "Two-sided, exact (Odeh and Owen); assumes a Gaussian population" : "")) },
  ];
  const first = res.findIndex(Boolean);
  const t0 = tol[first];
  return {
    tabs: [
      { name: "Distribution fits", columns: names, rows },
      { name: "Tolerance interval", columns: names, rows: tolRows },
    ],
    summary: `${names[first]}: best fit by AICc, ${DIST_NAMES[res[first]!.best]}.${t0 ? ` With 95% confidence, ${pct} of the population lies between ${fmt(t0.low)} and ${fmt(t0.high)}.` : ""}`,
  };
}

const WEIGHT_NAMES = { none: "Unweighted", linear: "Linear weights", quadratic: "Quadratic weights" } as const;

export function kappaAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error("Choose at least two columns: rater 2's categories.");
  const rows = usedRowIndexes(t, idx);
  const table = rows.map((r) => idx.map((i) => t.datasets[i].values[r]?.[0] ?? 0));
  if (table.flat().some((v) => v < 0 || !Number.isInteger(v))) throw new Error("Contingency tables hold counts: whole numbers of zero or more.");
  const w = a.options.kappaWeights ?? "none";
  const r = cohensKappa(table, table.length > 2 ? w : "none");
  const out: KVRow[] = [
    { label: "Cohen's kappa", section: true },
    { label: "Kappa", value: fmt(r.kappa) },
    { label: "Standard error", value: fmt(r.se) },
    { label: "95% confidence interval", value: `${fmt(r.ci[0])} to ${fmt(r.ci[1])}` },
    { label: "Strength of agreement (Landis and Koch)", value: kappaWords(r.kappa) },
    { label: "Weights", value: WEIGHT_NAMES[table.length > 2 ? w : "none"] },
    { label: "Is agreement better than chance?", section: true },
    { label: "z", value: fmt(r.z) },
    { label: "P value", value: formatP(r.p) },
    { label: "P value summary", value: pStars(r.p) },
    { label: "Statistically significant (P < 0.05)?", value: sig(r.p) },
    { label: "Agreement", section: true },
    { label: "Observed agreement", value: `${fmt(100 * r.observed)}%` },
    { label: "Agreement expected by chance", value: `${fmt(100 * r.expected)}%` },
    { label: "Largest kappa the totals allow", value: fmt(r.kappaMax) },
    { label: "Number of subjects rated", value: String(r.n) },
    { label: "Categories", value: String(r.k) },
    { label: "Method", value: "Rows are rater 1, columns rater 2, in the same order; standard errors of Fleiss, Cohen and Everitt" },
  ];
  return {
    tabs: [{ name: "Kappa", rows: out }],
    summary: `Kappa = ${fmt(r.kappa)} (95% CI ${fmt(r.ci[0])} to ${fmt(r.ci[1])}), ${pEq(r.p)}. Strength of agreement: ${kappaWords(r.kappa)}.`,
  };
}

export function cmhAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error("Choose two outcome columns.");
  const n = Math.max(0, ...idx.map((i) => t.datasets[i].values.length));
  const pairs = Math.floor(n / 2);
  const strata: [[number, number], [number, number]][] = [];
  const names: string[] = [];
  for (let s = 0; s < pairs; s++) {
    const cell = (r: number, c: number) => t.datasets[idx[c]].values[r]?.[0];
    const v = [cell(2 * s, 0), cell(2 * s, 1), cell(2 * s + 1, 0), cell(2 * s + 1, 1)];
    if (v.every((x) => x == null)) continue;
    const c = v.map((x) => x ?? 0);
    if (c.some((x) => x < 0 || !Number.isInteger(x))) throw new Error("Contingency tables hold counts: whole numbers of zero or more.");
    strata.push([[c[0], c[1]], [c[2], c[3]]]);
    const rt = t.rowTitles ?? [];
    names.push(rt[2 * s] || rt[2 * s + 1] ? `${rt[2 * s] || `Row ${2 * s + 1}`} / ${rt[2 * s + 1] || `Row ${2 * s + 2}`}` : `Stratum ${strata.length}`);
  }
  if (!strata.length) throw new Error("Enter the strata as pairs of rows: rows 1 and 2 are the first stratum, rows 3 and 4 the second, and so on.");
  const r = cmh(strata, !!a.options.yates);
  const out: KVRow[] = [
    { label: "Common odds ratio (Mantel-Haenszel)", section: true },
    { label: "Odds ratio", value: fmt(r.oddsRatio) },
    { label: "95% CI of odds ratio", value: `${fmt(r.orCI[0])} to ${fmt(r.orCI[1])}` },
    { label: "Relative risk (Mantel-Haenszel)", value: fmt(r.riskRatio) },
    { label: `Cochran-Mantel-Haenszel test${r.corrected ? " with continuity correction" : ""}`, section: true },
    { label: "Chi-square, df", value: `${fmt(r.chi2)}, 1` },
    { label: "P value", value: formatP(r.p) },
    { label: "P value summary", value: pStars(r.p) },
    { label: "Statistically significant (P < 0.05)?", value: sig(r.p) },
  ];
  if (r.breslowDay)
    out.push(
      { label: "Is the odds ratio the same in every stratum? (Breslow-Day)", section: true },
      { label: "Chi-square, df", value: `${fmt(r.breslowDay.chi2)}, ${r.breslowDay.df}` },
      { label: "P value", value: formatP(r.breslowDay.p) },
      { label: "Odds ratios differ (P < 0.05)?", value: sig(r.breslowDay.p) },
    );
  out.push(
    { label: "Data", section: true },
    { label: "Strata", value: String(r.strata.length) },
    { label: "Total count", value: String(r.n) },
    { label: "Method", value: "Each pair of rows is one stratum; odds ratio CI of Robins, Breslow and Greenland" },
  );
  const per: KVRow[] = [
    { label: "Stratum", section: true, values: ["Counts", "Odds ratio"] },
    ...r.strata.map((s, k) => ({ label: names[k], values: [`${s.cells[0][0]}, ${s.cells[0][1]} / ${s.cells[1][0]}, ${s.cells[1][1]}`, Number.isFinite(s.oddsRatio) ? fmt(s.oddsRatio) : "∞"] })),
  ];
  return {
    tabs: [
      { name: "Stratified analysis", rows: out },
      { name: "Each stratum", rows: per, columns: ["", ""] },
    ],
    summary:
      r.p < 0.05
        ? `Common odds ratio ${fmt(r.oddsRatio)} (95% CI ${fmt(r.orCI[0])} to ${fmt(r.orCI[1])}); the association is significant after allowing for the strata (Cochran-Mantel-Haenszel, ${pEq(r.p)}).`
        : `Common odds ratio ${fmt(r.oddsRatio)} (95% CI ${fmt(r.orCI[0])} to ${fmt(r.orCI[1])}); the association is not significant after allowing for the strata (Cochran-Mantel-Haenszel, ${pEq(r.p)}).`,
  };
}
