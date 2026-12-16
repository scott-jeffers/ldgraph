/** Outliers, ROC curves and Bland-Altman agreement for Column tables. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { clean } from "../stats/descriptive";
import { fmt, formatP, pStars } from "../stats/format";
import { blandAltman, grubbs, roc } from "../stats/columnExtras";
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
    { label: "Outlier values", values: res.map((r) => (r.outliers.length ? r.outliers.map(fmt).join(", ") : "None")) },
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
            .map((r, k) => (r.outliers.length ? `${names[k]}: ${r.outliers.map(fmt).join(", ")}` : ""))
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
