/** One-sample tests and frequency distributions of Column tables. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { clean } from "../stats/descriptive";
import { fmt, fmtDf, formatP, pStars } from "../stats/format";
import {
  autoBins,
  binCounts,
  oneSampleT,
  oneSampleWilcoxon,
} from "../stats/moreTests";
import { label, pEq, sig, type AnalysisOutput, type KVRow } from "./output";

export function oneSample(
  a: Analysis,
  t: DataTable,
  idx: number[],
): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const mu = a.options.mu ?? 0;
  const which = a.options.oneTest ?? "t";
  const names = idx.map((i) => label(t, i));
  const rows: KVRow[] = [];
  const summaries: string[] = [];
  const per = <R>(f: (x: (number | null)[]) => R) =>
    idx.map((i) => {
      try {
        return f(flatValues(t.datasets[i]));
      } catch {
        return null;
      }
    });
  const v = <R>(rs: (R | null)[], g: (r: R) => string) =>
    rs.map((r) => (r ? g(r) : ""));
  if (which !== "wilcoxon") {
    const rs = per((x) => oneSampleT(x, mu));
    rows.push(
      { label: "One sample t test", section: true },
      { label: "Theoretical mean", values: v(rs, (r) => fmt(r.hypothetical)) },
      { label: "Actual mean", values: v(rs, (r) => fmt(r.mean)) },
      { label: "Number of values", values: v(rs, (r) => String(r.n)) },
      {
        label: "t, df",
        values: v(rs, (r) => `t=${fmt(r.t)}, df=${fmtDf(r.df)}`),
      },
      { label: "P value (two tailed)", values: v(rs, (r) => formatP(r.p)) },
      { label: "P value summary", values: v(rs, (r) => pStars(r.p)) },
      { label: "Significant (alpha=0.05)?", values: v(rs, (r) => sig(r.p)) },
      { label: "How big is the discrepancy?", section: true },
      { label: "Discrepancy", values: v(rs, (r) => fmt(r.discrepancy)) },
      { label: "SD of discrepancy", values: v(rs, (r) => fmt(r.sd)) },
      { label: "SEM of discrepancy", values: v(rs, (r) => fmt(r.sem)) },
      {
        label: "95% confidence interval",
        values: v(rs, (r) => `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}`),
      },
      {
        label: "Effect size (Cohen's d)",
        values: v(rs, (r) => fmt(r.effectSize)),
      },
      {
        label: "R squared (partial eta squared)",
        values: v(rs, (r) => fmt((r.t * r.t) / (r.t * r.t + r.df))),
      },
    );
    rs.forEach(
      (r, k) =>
        r &&
        summaries.push(
          `${names[k]}: mean ${r.p < 0.05 ? "differs" : "does not differ significantly"} from ${fmt(mu)} (t test, ${pEq(r.p)})`,
        ),
    );
  }
  if (which !== "t") {
    const rs = per((x) => oneSampleWilcoxon(x, mu));
    rows.push(
      { label: "Wilcoxon signed rank test", section: true },
      {
        label: "Theoretical median",
        values: v(rs, (r) => fmt(r.hypothetical)),
      },
      { label: "Actual median", values: v(rs, (r) => fmt(r.median)) },
      { label: "Number of values", values: v(rs, (r) => String(r.n)) },
      { label: "Sum of signed ranks (W)", values: v(rs, (r) => fmt(r.W)) },
      {
        label: "Sum of positive ranks",
        values: v(rs, (r) => fmt(r.sumPositive)),
      },
      {
        label: "Sum of negative ranks",
        values: v(rs, (r) => fmt(r.sumNegative)),
      },
      {
        label: "Values equal to the theoretical median",
        values: v(rs, (r) => `${r.zeros} (left out)`),
      },
      { label: "P value (two tailed)", values: v(rs, (r) => formatP(r.p)) },
      {
        label: "Exact or estimate?",
        values: v(rs, (r) => (r.exact ? "Exact" : "Estimate")),
      },
      { label: "P value summary", values: v(rs, (r) => pStars(r.p)) },
      { label: "Significant (alpha=0.05)?", values: v(rs, (r) => sig(r.p)) },
    );
    rs.forEach(
      (r, k) =>
        r &&
        summaries.push(
          `${names[k]}: median ${r.p < 0.05 ? "differs" : "does not differ significantly"} from ${fmt(mu)} (Wilcoxon, ${pEq(r.p)})`,
        ),
    );
  }
  if (!summaries.length)
    throw new Error("Each data set needs at least two values.");
  return {
    tabs: [{ name: "Results", columns: names, rows }],
    summary: summaries.join(". ") + ".",
  };
}

export function frequency(
  a: Analysis,
  t: DataTable,
  idx: number[],
): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const o = a.options;
  const sets = idx.map((i) => clean(flatValues(t.datasets[i])));
  const all = sets.flat();
  if (!all.length) throw new Error("Enter some values to tabulate.");
  const bins = autoBins(all, o.binWidth, o.binStart);
  const names = idx.map((i) => label(t, i));
  const as = o.freqAs ?? "count";
  const counts = sets.map((x) => {
    let c = binCounts(x, bins.edges);
    if (o.cumulative) {
      let run = 0;
      c = c.map((v) => (run += v));
    }
    return as === "count"
      ? c
      : c.map((v) =>
          x.length ? (v / x.length) * (as === "percent" ? 100 : 1) : 0,
        );
  });
  const what = `${o.cumulative ? "Cumulative " : ""}${as === "count" ? "count" : as === "percent" ? "percent" : "fraction"}`;
  const nb = bins.edges.length - 1;
  const rows: KVRow[] = [
    { label: "Bin center", section: true, values: ["Bin range", ...names] },
    ...Array.from({ length: nb }, (_, b) => ({
      label: fmt((bins.edges[b] + bins.edges[b + 1]) / 2),
      values: [
        `${fmt(bins.edges[b])} to ${fmt(bins.edges[b + 1])}`,
        ...counts.map((c) => (as === "count" ? String(c[b]) : fmt(c[b]))),
      ],
    })),
    { label: "Settings", section: true },
    {
      label: "Bin width",
      values: [fmt(bins.width) + (o.binWidth ? "" : " (automatic)")],
    },
    { label: "Values tabulated", values: [what.toLowerCase()] },
    {
      label: "Number of values",
      values: ["", ...sets.map((x) => String(x.length))],
    },
  ];
  return {
    tabs: [
      {
        name: "Frequency distribution",
        columns: ["", ...names.map(() => "")],
        rows,
      },
    ],
    summary: `${nb} bins of width ${fmt(bins.width)} from ${fmt(bins.edges[0])} to ${fmt(bins.edges[nb])}. Each value is counted in the bin that starts at or below it; the last bin also takes its upper edge.`,
  };
}
