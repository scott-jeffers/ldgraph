/** General linear model (ANCOVA) on a Multiple variables table: one row per subject. */
import type { Analysis, DataTable } from "../model/types";
import { fmt, formatP, pStars } from "../stats/format";
import { generalLinearModel, type GlmCovariate, type GlmFactor } from "../stats/glm";
import { label, pEq, type AnalysisOutput, type KVRow } from "./output";

/** Data sets used as factors: the ones chosen, else every category (text) column. */
export function glmFactorIds(a: Analysis, t: DataTable, picked: string[], yId: string): string[] {
  const chosen = a.options.glmFactors;
  const ids = picked.filter((id) => id !== yId);
  if (chosen) return ids.filter((id) => chosen.includes(id));
  return ids.filter((id) => !!t.datasets.find((d) => d.id === id)?.levels);
}

export function glmAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error("Choose the outcome and at least one factor or covariate.");
  const yId = a.options.yVar && idx.some((i) => t.datasets[i].id === a.options.yVar) ? a.options.yVar : t.datasets[idx[0]].id;
  const yi = idx.find((i) => t.datasets[i].id === yId)!;
  if (t.datasets[yi].levels) throw new Error("The outcome must be a number column, not a text column.");
  const factorIds = glmFactorIds(
    a,
    t,
    idx.map((i) => t.datasets[i].id),
    yId,
  );
  const fi = idx.filter((i) => i !== yi && factorIds.includes(t.datasets[i].id));
  const ci = idx.filter((i) => i !== yi && !factorIds.includes(t.datasets[i].id));
  for (const i of ci) if (t.datasets[i].levels) throw new Error(`${label(t, i)} holds text, so it can only be a factor.`);
  const n = Math.max(...idx.map((i) => t.datasets[i].values.length));
  const y: number[] = [];
  const raw: number[][] = [];
  let dropped = 0;
  for (let r = 0; r < n; r++) {
    const v = [yi, ...fi, ...ci].map((i) => t.datasets[i].values[r]?.[0]);
    if (v.every((u) => u == null)) continue;
    if (v.some((u) => u == null || !Number.isFinite(u))) {
      dropped++;
      continue;
    }
    y.push(v[0] as number);
    raw.push(v.slice(1) as number[]);
  }
  const factors: GlmFactor[] = fi.map((i, q) => {
    const ds = t.datasets[i];
    const vals = raw.map((r) => r[q]);
    if (ds.levels) {
      const used = [...new Set(vals)].sort((x, z) => x - z);
      return { name: label(t, i), levels: used.map((c) => ds.levels![c - 1] ?? String(c)), codes: vals.map((v) => used.indexOf(v)) };
    }
    const used = [...new Set(vals)].sort((x, z) => x - z);
    if (used.length > 20) throw new Error(`${label(t, i)} has ${used.length} different values: make it a covariate, not a factor.`);
    return { name: label(t, i), levels: used.map((v) => fmt(v)), codes: vals.map((v) => used.indexOf(v)) };
  });
  const covs: GlmCovariate[] = ci.map((i, q) => ({ name: label(t, i), values: raw.map((r) => r[fi.length + q]) }));
  const inter = a.options.glmInteractions ?? "factors";
  const r = generalLinearModel(y, factors, covs, inter);
  const yName = label(t, yi);

  const anova: KVRow[] = [
    { label: "Source of variation", section: true, values: ["SS (Type III)", "DF", "MS", "F (DFn, DFd)", "P value", ""] },
    ...r.terms.map((s) => ({
      label: s.name,
      values: [fmt(s.ss), String(s.df), fmt(s.ms), `F (${s.df}, ${r.residual.df}) = ${fmt(s.F)}`, formatP(s.p), pStars(s.p)],
    })),
    { label: "Residual", values: [fmt(r.residual.ss), String(r.residual.df), fmt(r.residual.ms), "", "", ""] },
    { label: "Total", values: [fmt(r.total.ss), String(r.total.df), "", "", "", ""] },
    { label: "Whole model", section: true },
    { label: "Model", values: [fmt(r.model.ss), String(r.model.df), fmt(r.model.ss / r.model.df), `F (${r.model.df}, ${r.residual.df}) = ${fmt(r.model.F)}`, formatP(r.model.p), pStars(r.model.p)] },
    { label: "R squared", value: fmt(r.rSquared) },
    { label: "Adjusted R squared", value: fmt(r.adjRSquared) },
    { label: "Root mean square error", value: fmt(r.rmse) },
    { label: "Data", section: true },
    { label: "Outcome (Y)", value: yName },
    { label: "Factors", value: factors.map((f) => f.name).join(", ") || "None" },
    { label: "Covariates", value: covs.map((c) => c.name).join(", ") || "None" },
    { label: "Rows analyzed", value: String(r.n) },
    { label: "Rows left out (a blank value)", value: String(dropped) },
    {
      label: "Interactions",
      value: inter === "none" ? "None (main effects only)" : inter === "factors" ? "Between factors" : "Between factors, and each factor with each covariate",
    },
    { label: "Method", value: "Least squares; Type III sums of squares with sum-to-zero coding of factors" },
  ];

  const lsRows: KVRow[] = [];
  for (const f of r.lsmeans) {
    lsRows.push({ label: f.factor, section: true, values: ["LS mean", "Std. error", "95% CI", "n", "", ""] });
    for (const m of f.means) lsRows.push({ label: m.level, values: [fmt(m.mean), fmt(m.se), `${fmt(m.ci[0])} to ${fmt(m.ci[1])}`, String(m.n), "", ""] });
    const k = f.means.length;
    lsRows.push({
      label: k > 2 ? "Differences (Tukey-Kramer)" : "Difference",
      section: true,
      values: ["Difference", "Std. error", k > 2 ? "95% CI (adjusted)" : "95% CI", "t", "P value", ""],
    });
    for (const d of f.diffs)
      lsRows.push({
        label: `${d.a} − ${d.b}`,
        values: [fmt(d.diff), fmt(d.se), `${fmt(d.ci[0])} to ${fmt(d.ci[1])}`, fmt(d.t), formatP(d.p), pStars(d.p)],
      });
  }
  if (r.covMeans.length)
    lsRows.push(
      { label: "LS means are computed at", section: true },
      ...r.covMeans.map((c) => ({ label: c.name, value: `${fmt(c.mean)} (mean)` })),
    );

  const coefRows: KVRow[] = [
    { label: "Parameter", section: true, values: ["Estimate", "Std. error", "95% CI", "t", "P value", ""] },
    ...r.coefs.map((c) => ({
      label: c.name === "Intercept" ? "Intercept" : c.name,
      values: [fmt(c.estimate), fmt(c.se), `${fmt(c.ci[0])} to ${fmt(c.ci[1])}`, fmt(c.t), formatP(c.p), pStars(c.p)],
    })),
    { label: "Coding", value: "Each factor level is compared with the average of all levels (the last level is minus the sum of the others)." },
  ];

  const sig = r.terms.filter((s) => s.p < 0.05).map((s) => s.name);
  const summary = sig.length
    ? `General linear model of ${yName}: significant effects of ${sig.join(", ")} (${sig.map((n) => pEq(r.terms.find((s) => s.name === n)!.p)).join(", ")}).`
    : `General linear model of ${yName}: no factor or covariate has a significant effect (whole model ${pEq(r.model.p)}).`;

  return {
    tabs: [
      { name: "Tests of effects", rows: anova, columns: Array(6).fill("") },
      ...(r.lsmeans.length ? [{ name: "LS means", rows: lsRows, columns: Array(6).fill("") }] : []),
      { name: "Parameter estimates", rows: coefRows, columns: Array(6).fill("") },
    ],
    summary,
  };
}
