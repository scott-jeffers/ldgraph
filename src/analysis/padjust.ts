/** Correct a list of P values for multiple comparisons. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { fmt, formatP } from "../stats/format";
import { benjaminiHochberg, bonferroni, holm, holmSidak, sidak, twoStageBKY } from "../stats/multiple";
import { label, type AnalysisOutput, type KVRow } from "./output";

const ALPHA = 0.05;

export function pAdjustAnalysis(_a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 1) throw new Error("Choose the one data set that holds the P values.");
  const raw = flatValues(t.datasets[idx[0]]);
  const rows: number[] = [];
  raw.forEach((v, r) => {
    if (v != null && Number.isFinite(v)) rows.push(r);
  });
  if (rows.length < 2) throw new Error("Enter at least two P values, one per row.");
  const p = rows.map((r) => raw[r]!);
  if (p.some((v) => v < 0 || v > 1)) throw new Error("P values must be between 0 and 1.");
  const methods: { name: string; adj: number[]; fdr?: boolean }[] = [
    { name: "Bonferroni", adj: bonferroni(p) },
    { name: "Holm", adj: holm(p) },
    { name: "Šídák", adj: sidak(p) },
    { name: "Holm-Šídák", adj: holmSidak(p) },
    { name: "FDR q (Benjamini-Hochberg)", adj: benjaminiHochberg(p), fdr: true },
    { name: "FDR q (two-stage Benjamini-Krieger-Yekutieli)", adj: twoStageBKY(p, ALPHA).q, fdr: true },
  ];
  const rowName = (r: number) => t.rowTitles?.[r] || `Row ${r + 1}`;
  const table: KVRow[] = [
    { label: "Comparison", section: true, values: ["P value", ...methods.map((m) => m.name)] },
    ...rows.map((r, k) => ({
      label: rowName(r),
      values: [formatP(p[k]), ...methods.map((m) => (m.adj[k] < ALPHA ? `${formatP(m.adj[k])} *` : formatP(m.adj[k])))],
    })),
  ];
  const raw05 = p.filter((v) => v < ALPHA).length;
  const summary: KVRow[] = [
    { label: "Table analyzed", value: t.name },
    { label: "Data set", value: label(t, idx[0]) },
    { label: "Number of P values", value: String(p.length) },
    { label: "Threshold", value: `Alpha (or Q for FDR) = ${fmt(ALPHA)}` },
    { label: "How many are significant or discoveries?", section: true },
    { label: "Uncorrected (P < 0.05)", value: String(raw05) },
    ...methods.map((m) => ({ label: m.name, value: String(m.adj.filter((v) => v < ALPHA).length) })),
    { label: "What the methods control", section: true },
    { label: "Bonferroni, Holm, Šídák, Holm-Šídák", value: "Familywise error rate: the chance of any false positive across all the comparisons" },
    { label: "FDR methods", value: "False discovery rate: the expected fraction of discoveries that are false" },
    { label: "Note", value: "Holm and Holm-Šídák are always at least as powerful as Bonferroni and Šídák. Šídák methods assume the tests are independent." },
  ];
  const holmN = methods[1].adj.filter((v) => v < ALPHA).length;
  const bhN = methods[4].adj.filter((v) => v < ALPHA).length;
  return {
    tabs: [
      { name: "Adjusted P values", columns: Array(methods.length + 1).fill(""), rows: table },
      { name: "Summary", rows: summary },
    ],
    summary: `${raw05} of ${p.length} P values are below 0.05 before correction; ${holmN} remain after Holm correction and ${bhN} are discoveries at a 5% false discovery rate.`,
  };
}
