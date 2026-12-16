/** Outliers, ROC curves and Bland-Altman agreement for Column tables. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { clean, describe } from "../stats/descriptive";
import { fmt, formatP, pStars } from "../stats/format";
import { blandAltman, grubbs, roc } from "../stats/columnExtras";
import { goodnessOfFit } from "../stats/contingency";
import { threeWayAnova } from "../stats/anova3";
import { label, pEq, sig, type AnalysisOutput, type KVRow } from "./output";

const pct = (v: number) => `${fmt(100 * v)}%`;

export function outliers(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const alpha = a.options.outlierAlpha ?? 0.05;
  const iterate = a.options.outlierIterate ?? true;
  const names = idx.map((i) => label(t, i));
  const res = idx.map((i) => grubbs(clean(flatValues(t.datasets[i])), alpha, iterate));
  const rows: KVRow[] = [
    { label: "Grubbs test", section: true },
    { label: "Alpha", values: res.map(() => fmt(alpha)) },
    { label: "Repeated until no outlier is left?", values: res.map(() => (iterate ? "Yes" : "No, one test only")) },
    { label: "Number of values", values: res.map((r) => String(r.kept.length + r.outliers.length)) },
    { label: "Outliers found", values: res.map((r) => String(r.outliers.length)) },
    { label: "Outlier values", values: res.map((r) => (r.outliers.length ? r.outliers.map((v) => fmt(v)).join(", ") : "None")) },
    { label: "Values kept", values: res.map((r) => String(r.kept.length)) },
    { label: "Last step", section: true },
    { label: "Most extreme value", values: res.map((r) => (r.steps.length ? fmt(r.steps[r.steps.length - 1].value) : "")) },
    { label: "G", values: res.map((r) => (r.steps.length ? fmt(r.steps[r.steps.length - 1].G) : "")) },
    { label: "Critical G", values: res.map((r) => (r.steps.length ? fmt(r.steps[r.steps.length - 1].critical) : "")) },
    { label: "P value", values: res.map((r) => (r.steps.length ? formatP(r.steps[r.steps.length - 1].p) : "")) },
  ];
  const steps: KVRow[] = [];
  res.forEach((r, k) => {
    steps.push({ label: names[k], section: true, values: ["Value tested", "n", "G", "Critical G", "P value", "Outlier?"] });
    r.steps.forEach((s, j) =>
      steps.push({
        label: `Step ${j + 1}`,
        values: [fmt(s.value), String(s.n), fmt(s.G), fmt(s.critical), formatP(s.p), s.G > s.critical ? "Yes" : "No"],
      }),
    );
    if (!r.steps.length) steps.push({ label: "Not tested", values: ["Needs at least three values that are not all equal."] });
  });
  const cleaned: KVRow[] = [];
  const longest = Math.max(...res.map((r) => r.kept.length));
  for (let i = 0; i < longest; i++) cleaned.push({ label: String(i + 1), values: res.map((r) => (i < r.kept.length ? fmt(r.kept[i]) : "")) });
  const total = res.reduce((s, r) => s + r.outliers.length, 0);
  return {
    tabs: [
      { name: "Results", columns: names, rows },
      { name: "Steps", rows: steps },
      { name: "Cleaned data", columns: names, rows: cleaned },
    ],
    summary:
      total === 0
        ? `Grubbs test (alpha = ${fmt(alpha)}) found no outliers.`
        : `Grubbs test (alpha = ${fmt(alpha)}) flagged ${total} outlier${total > 1 ? "s" : ""}: ${res
            .map((r, k) => (r.outliers.length ? `${names[k]}: ${r.outliers.map((v) => fmt(v)).join(", ")}` : ""))
            .filter(Boolean)
            .join("; ")}. Check each one before excluding it.`,
  };
}

export function rocAnalysis(_a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error("Choose two data sets: controls first, then patients.");
  const [c, p] = idx.map((i) => clean(flatValues(t.datasets[i])));
  const r = roc(c, p);
  const [nc, np] = idx.map((i) => label(t, i));
  const rows: KVRow[] = [
    { label: "Area under the ROC curve", section: true },
    { label: "Area", value: fmt(r.auc) },
    { label: "Std. error (Hanley-McNeil)", value: fmt(r.se) },
    { label: "95% confidence interval", value: `${fmt(r.ci[0])} to ${fmt(r.ci[1])}` },
    { label: "P value (vs area = 0.5)", value: formatP(r.p) },
    { label: "P value summary", value: pStars(r.p) },
    { label: "Data", section: true },
    { label: `Controls (${nc})`, value: String(r.nControls) },
    { label: `Patients (${np})`, value: String(r.nPatients) },
    { label: "Direction", value: "Patients have higher values; values above the cutoff are called positive" },
  ];
  const cut: KVRow[] = [
    { label: "Cutoff", section: true, values: ["Sensitivity", "95% CI", "Specificity", "95% CI", "Likelihood ratio"] },
    ...r.points.map((q) => ({
      label: `> ${fmt(q.cutoff)}`,
      values: [
        pct(q.sensitivity),
        `${pct(q.sensCI[0])} to ${pct(q.sensCI[1])}`,
        pct(q.specificity),
        `${pct(q.specCI[0])} to ${pct(q.specCI[1])}`,
        Number.isFinite(q.likelihoodRatio) ? fmt(q.likelihoodRatio) : "",
      ],
    })),
  ];
  const curve: KVRow[] = [
    { label: "Cutoff", section: true, values: ["100% − Specificity%", "Sensitivity%"] },
    { label: "(all positive)", values: ["100", "100"] },
    ...r.points.map((q) => ({ label: `> ${fmt(q.cutoff)}`, values: [fmt(100 * (1 - q.specificity)), fmt(100 * q.sensitivity)] })),
    { label: "(all negative)", values: ["0", "0"] },
  ];
  return {
    tabs: [
      { name: "Area", rows },
      { name: "Sensitivity and specificity", rows: cut },
      { name: "ROC curve", rows: curve },
    ],
    summary: `Area under the ROC curve = ${fmt(r.auc)} (95% CI ${fmt(r.ci[0])} to ${fmt(r.ci[1])}); ${np} ${r.p < 0.05 ? "is distinguished from" : "is not significantly distinguished from"} ${nc} (${pEq(r.p)}). Sensitivity and specificity CIs are Clopper-Pearson exact.`,
  };
}

export function blandAltmanAnalysis(_a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error("Choose the two data sets that measure the same subjects.");
  const [na, nb] = idx.map((i) => label(t, i));
  const r = blandAltman(flatValues(t.datasets[idx[0]]), flatValues(t.datasets[idx[1]]));
  const rows: KVRow[] = [
    { label: `Difference (${na} − ${nb})`, section: true },
    { label: "Bias", value: fmt(r.bias) },
    { label: "SD of bias", value: fmt(r.sdDiff) },
    { label: "95% CI of bias", value: `${fmt(r.biasCI[0])} to ${fmt(r.biasCI[1])}` },
    { label: "95% limits of agreement", section: true },
    { label: "From", value: fmt(r.loa[0]) },
    { label: "To", value: fmt(r.loa[1]) },
    { label: "Data", section: true },
    { label: "Pairs analyzed", value: String(r.n) },
    { label: "Is the bias significant?", value: sig(r.biasCI[0] > 0 || r.biasCI[1] < 0 ? 0 : 1) },
  ];
  const pts: KVRow[] = [
    { label: "Row", section: true, values: ["Average", "Difference"] },
    ...r.diffs.map((d, i) => ({ label: String(i + 1), values: [fmt(r.averages[i]), fmt(d)] })),
  ];
  return {
    tabs: [
      { name: "Bias and agreement", rows },
      { name: "Difference vs. average", rows: pts },
    ],
    summary: `${na} reads ${fmt(Math.abs(r.bias))} ${r.bias >= 0 ? "higher" : "lower"} than ${nb} on average; 95% of differences are expected between ${fmt(r.loa[0])} and ${fmt(r.loa[1])} (Bland-Altman).`,
  };
}

/**
 * Chi-square goodness of fit: the first data set holds observed counts, one per row; the
 * second, if chosen, holds the expected counts or percents (rescaled to the observed total).
 * With one data set every row is expected to be equally common.
 */
export function gofAnalysis(_a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length || idx.length > 2) throw new Error("Choose the observed counts, and optionally the expected values.");
  const obsRaw = flatValues(t.datasets[idx[0]]);
  const expRaw = idx[1] !== undefined ? flatValues(t.datasets[idx[1]]) : null;
  const rows: number[] = [];
  obsRaw.forEach((v, r) => {
    if (v == null || !Number.isFinite(v)) return;
    if (expRaw && (expRaw[r] == null || !Number.isFinite(expRaw[r]!))) return;
    rows.push(r);
  });
  if (rows.length < 2) throw new Error("Goodness of fit needs at least two categories (rows).");
  const obs = rows.map((r) => obsRaw[r]!);
  if (obs.some((v) => v < 0 || !Number.isInteger(v))) throw new Error("Observed values must be counts: whole numbers of zero or more.");
  const exp = expRaw ? rows.map((r) => expRaw[r]!) : rows.map(() => 1);
  if (exp.some((v) => !(v > 0))) throw new Error("Expected values must all be above zero.");
  const g = goodnessOfFit(obs, exp);
  const small = g.expected.filter((e) => e < 5).length;
  const res: KVRow[] = [
    { label: "Chi-square goodness of fit", section: true },
    { label: "Chi-square, df", value: `${fmt(g.chi2)}, ${g.df}` },
    { label: "P value", value: formatP(g.p) },
    { label: "P value summary", value: pStars(g.p) },
    { label: "Does the distribution differ from expected?", value: sig(g.p) },
    { label: "Expected values", value: expRaw ? `From ${label(t, idx[1])}, scaled to the observed total` : "Equal in every category" },
  ];
  if (small) res.push({ label: "Caution", value: `${small} categor${small > 1 ? "ies have" : "y has"} an expected count under 5, so the chi-square approximation may be poor.` });
  const cats: KVRow[] = [
    { label: "Category", section: true, values: ["Observed", "Expected", "(O − E)² / E"] },
    ...rows.map((r, k) => ({
      label: `Row ${r + 1}`,
      values: [String(obs[k]), fmt(g.expected[k]), fmt((obs[k] - g.expected[k]) ** 2 / g.expected[k])],
    })),
  ];
  return {
    tabs: [
      { name: "Results", rows: res },
      { name: "Observed vs. expected", rows: cats },
    ],
    summary: `The observed counts ${g.p < 0.05 ? "differ significantly" : "do not differ significantly"} from the expected distribution (chi-square goodness of fit, ${pEq(g.p)}).`,
  };
}

/** Row statistics: mean, SD, SEM and n of each row, either per data set (its replicates) or across all chosen data sets. */
export function rowStats(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const across = a.options.rowScope === "all";
  const n = Math.max(0, ...idx.map((i) => t.datasets[i].values.length));
  const rowName = (r: number) => (t.kind === "xy" ? (t.x[r] == null ? `Row ${r + 1}` : `X = ${fmt(t.x[r]!)}`) : t.rowTitles?.[r] || `Row ${r + 1}`);
  const vals = (i: number, r: number) => (t.datasets[i].values[r] ?? []).filter((v): v is number => v != null && Number.isFinite(v));
  const cell = (xs: number[]) => {
    if (!xs.length) return ["", "", "", "0"];
    const d = describe(xs);
    return [fmt(d.mean), d.n > 1 ? fmt(d.sd) : "", d.n > 1 ? fmt(d.sem) : "", String(d.n)];
  };
  const rows: KVRow[] = [];
  if (across) {
    rows.push({ label: "Row", section: true, values: ["Mean", "SD", "SEM", "N"] });
    for (let r = 0; r < n; r++) {
      const xs = idx.flatMap((i) => vals(i, r));
      if (xs.length) rows.push({ label: rowName(r), values: cell(xs) });
    }
  } else {
    for (const i of idx) {
      rows.push({ label: label(t, i), section: true, values: ["Mean", "SD", "SEM", "N"] });
      for (let r = 0; r < n; r++) {
        const xs = vals(i, r);
        if (xs.length) rows.push({ label: rowName(r), values: cell(xs) });
      }
    }
  }
  if (!rows.some((r) => !r.section)) throw new Error("Enter some values to summarize.");
  return {
    tabs: [{ name: "Row statistics", rows, columns: ["", "", "", ""] }],
    summary: across ? "Mean, SD, SEM and n of every row, across all chosen data sets." : "Mean, SD, SEM and n of the replicates in every row of each data set.",
  };
}

/**
 * Three-way ANOVA on a Grouped table: rows are the first factor; the chosen data sets are
 * split into equal consecutive blocks, one block per level of the third factor (the first
 * half and the second half for two levels), and position within a block is the second factor.
 */
export function anova3Analysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const L = Math.max(2, Math.round(a.options.levels3 ?? 2));
  if (idx.length < 2 * L || idx.length % L) throw new Error(`Choose a multiple of ${L} data sets: ${L} equal blocks, one per level of the third factor, each with at least two data sets.`);
  const B = idx.length / L;
  const nRows = Math.max(...idx.map((i) => t.datasets[i].values.length));
  const rows: number[] = [];
  for (let r = 0; r < nRows; r++) if (idx.some((i) => (t.datasets[i].values[r] ?? []).some((v) => v != null && Number.isFinite(v)))) rows.push(r);
  const cells = rows.map((r) =>
    Array.from({ length: B }, (_, b) =>
      Array.from({ length: L }, (_, c) => (t.datasets[idx[c * B + b]].values[r] ?? []).filter((v): v is number => v != null && Number.isFinite(v))),
    ),
  );
  const res = threeWayAnova(cells, ["Row factor", "Column factor", "Column group"]);
  const out: KVRow[] = [
    { label: "Source of variation", section: true, values: ["SS", "DF", "MS", "F (DFn, DFd)", "P value", ""] },
    ...res.terms.map((x) => ({
      label: x.name,
      values: [
        fmt(x.ss),
        String(x.df),
        fmt(x.ms),
        x.F !== undefined ? `F (${x.df}, ${res.terms[res.terms.length - 1].df}) = ${fmt(x.F)}` : "",
        x.p !== undefined ? formatP(x.p) : "",
        x.p !== undefined ? pStars(x.p) : "",
      ],
    })),
    { label: "Total", values: [fmt(res.ssTotal), String(res.n - 1), "", "", "", ""] },
  ];
  const design: KVRow[] = [
    { label: "Factors", section: true },
    { label: "Row factor", value: `${rows.length} levels (rows)` },
    { label: "Column factor", value: `${B} levels (position within each block of data sets)` },
    {
      label: "Column group",
      value: Array.from({ length: L }, (_, c) => `${c + 1}: ${idx.slice(c * B, c * B + B).map((i) => label(t, i)).join(", ")}`).join("; "),
    },
    { label: "Values analyzed", value: String(res.n) },
    { label: "Sums of squares", value: "Type III (effect coding), valid with unequal cell sizes" },
  ];
  const sigs = res.terms.filter((x) => x.p !== undefined && x.p < 0.05).map((x) => x.name);
  return {
    tabs: [
      { name: "ANOVA table", rows: out, columns: Array(6).fill("") },
      { name: "Design", rows: design },
    ],
    summary: sigs.length ? `Significant at P < 0.05: ${sigs.join(", ")} (three-way ANOVA).` : "No main effect or interaction is significant at P < 0.05 (three-way ANOVA).",
  };
}
