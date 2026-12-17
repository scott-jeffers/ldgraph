/** Multiple linear and logistic regression on a Multiple variables table: one row per subject. */
import type { Analysis, DataTable } from "../model/types";
import { fmt, formatP, pStars } from "../stats/format";
import { logisticRegression, multipleRegression } from "../stats/multireg";
import { demingRegression, pca } from "../stats/pcaDeming";
import { coxRegression } from "../stats/cox";
import { countRegression } from "../stats/poisson";
import { label, pEq, type AnalysisOutput, type KVRow } from "./output";

/** The outcome is the chosen Y variable (or the first chosen); rows missing any used value are left out. */
function design(a: Analysis, t: DataTable, idx: number[], extra?: string) {
  if (idx.length < 2) throw new Error("Choose the outcome and at least one predictor.");
  const yId = a.options.yVar && idx.some((i) => t.datasets[i].id === a.options.yVar) ? a.options.yVar : t.datasets[idx[0]].id;
  const yi = idx.find((i) => t.datasets[i].id === yId)!;
  const ei = extra ? idx.find((i) => i !== yi && t.datasets[i].id === extra) : undefined;
  const xi = idx.filter((i) => i !== yi && i !== ei);
  if (!xi.length) throw new Error("Choose at least one predictor besides the outcome.");
  const n = Math.max(...idx.map((i) => t.datasets[i].values.length));
  const y: number[] = [];
  const x: number[][] = [];
  const e: number[] = [];
  let dropped = 0;
  for (let r = 0; r < n; r++) {
    const v = [yi, ...xi, ...(ei !== undefined ? [ei] : [])].map((i) => t.datasets[i].values[r]?.[0]);
    if (v.every((u) => u == null)) continue;
    if (v.some((u) => u == null || !Number.isFinite(u))) {
      dropped++;
      continue;
    }
    y.push(v[0] as number);
    x.push(v.slice(1, 1 + xi.length) as number[]);
    if (ei !== undefined) e.push(v[1 + xi.length] as number);
  }
  return { y, x, yName: label(t, yi), names: xi.map((i) => label(t, i)), dropped, exposure: ei !== undefined ? e : undefined, eName: ei !== undefined ? label(t, ei) : "" };
}

export function multiRegAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const d = design(a, t, idx);
  const r = multipleRegression(d.y, d.x, d.names);
  const coefRows: KVRow[] = [
    { label: "Parameter", section: true, values: ["Estimate", "Std. error", "95% CI", "t", "P value", "", "VIF"] },
    ...r.coefs.map((c) => ({
      label: c.name === "Intercept" ? "β0 (intercept)" : c.name,
      values: [fmt(c.estimate), fmt(c.se), `${fmt(c.ci[0])} to ${fmt(c.ci[1])}`, fmt(c.stat), formatP(c.p), pStars(c.p), c.vif !== undefined ? fmt(c.vif) : ""],
    })),
  ];
  const fitRows: KVRow[] = [
    { label: "Goodness of fit", section: true },
    { label: "R squared", value: fmt(r.rSquared) },
    { label: "Adjusted R squared", value: fmt(r.adjRSquared) },
    { label: "Sy.x (RMSE)", value: fmt(r.syx) },
    { label: "Sum of squares", value: fmt(r.sse) },
    { label: "AICc", value: fmt(r.aicc) },
    { label: "Does the model fit better than the mean alone?", section: true },
    { label: "F (DFn, DFd)", value: `${fmt(r.F)} (${r.dfn}, ${r.dfd})` },
    { label: "P value", value: formatP(r.p) },
    { label: "Data", section: true },
    { label: "Outcome (Y)", value: d.yName },
    { label: "Rows analyzed", value: String(r.n) },
    { label: "Rows left out (a blank value)", value: String(d.dropped) },
  ];
  const eq = `${d.yName} = ${fmt(r.coefs[0].estimate)}${r.coefs
    .slice(1)
    .map((c) => ` ${c.estimate < 0 ? "−" : "+"} ${fmt(Math.abs(c.estimate))}·${c.name}`)
    .join("")}`;
  return {
    tabs: [
      { name: "Parameter estimates", rows: coefRows, columns: Array(7).fill("") },
      { name: "Goodness of fit", rows: [...fitRows, { label: "Equation", section: true }, { label: "", value: eq }] },
    ],
    summary: `Multiple linear regression of ${d.yName} on ${d.names.join(", ")}: R² = ${fmt(r.rSquared)}, the model ${r.p < 0.05 ? "fits significantly better" : "does not fit significantly better"} than the mean alone (${pEq(r.p)}).`,
  };
}

export function logisticAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const d = design(a, t, idx);
  const r = logisticRegression(d.y, d.x, d.names);
  const coefRows: KVRow[] = [
    { label: "Parameter", section: true, values: ["Estimate (log odds)", "Std. error", "Odds ratio", "95% CI of odds ratio", "z", "P value", ""] },
    ...r.coefs.map((c) => ({
      label: c.name === "Intercept" ? "β0 (intercept)" : c.name,
      values: [fmt(c.estimate), fmt(c.se), fmt(c.oddsRatio), `${fmt(c.orCI[0])} to ${fmt(c.orCI[1])}`, fmt(c.stat), formatP(c.p), pStars(c.p)],
    })),
  ];
  const fitRows: KVRow[] = [
    { label: "Likelihood ratio test (vs. intercept only)", section: true },
    { label: "Chi-square, df", value: `${fmt(r.lrChi2)}, ${r.lrDf}` },
    { label: "P value", value: formatP(r.lrP) },
    { label: "Goodness of fit", section: true },
    { label: "Log likelihood", value: fmt(r.logLik) },
    { label: "Log likelihood, intercept only", value: fmt(r.logLikNull) },
    { label: "McFadden's pseudo R squared", value: fmt(r.mcfaddenR2) },
    { label: "Tjur's R squared", value: fmt(r.tjurR2) },
    { label: "AIC", value: fmt(r.aic) },
    { label: "Data", section: true },
    { label: "Outcome (Y, coded 0 or 1)", value: d.yName },
    { label: "Rows analyzed", value: String(r.n) },
    { label: "Rows with Y = 1", value: String(r.events) },
    { label: "Rows left out (a blank value)", value: String(d.dropped) },
    { label: "Method", value: "Maximum likelihood (Newton-Raphson); Wald z tests and CIs" },
  ];
  return {
    tabs: [
      { name: "Parameter estimates", rows: coefRows, columns: Array(7).fill("") },
      { name: "Goodness of fit", rows: fitRows },
    ],
    summary: `Logistic regression of ${d.yName} on ${d.names.join(", ")}: the predictors ${r.lrP < 0.05 ? "significantly predict" : "do not significantly predict"} the outcome (likelihood ratio test, ${pEq(r.lrP)}).`,
  };
}

const COUNT_MODEL = {
  poisson: "Poisson",
  quasi: "Quasi-Poisson (SEs scaled by the dispersion)",
  negbin: "Negative binomial (variance μ + αμ²)",
} as const;

/** Poisson, quasi-Poisson or negative binomial regression of a count on one or more predictors. */
export function poissonAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const d = design(a, t, idx, a.options.exposureVar);
  const model = a.options.countModel ?? "poisson";
  const r = countRegression(d.y, d.x, d.names, model, d.exposure);
  const coefRows: KVRow[] = [
    { label: "Parameter", section: true, values: ["Estimate (log rate)", "Std. error", "Rate ratio", "95% CI of rate ratio", "z", "P value", ""] },
    ...r.coefs.map((c) => ({
      label: c.name === "Intercept" ? "β0 (intercept)" : c.name,
      values: [fmt(c.estimate), fmt(c.se), fmt(c.rateRatio), `${fmt(c.rrCI[0])} to ${fmt(c.rrCI[1])}`, fmt(c.z), formatP(c.p), pStars(c.p)],
    })),
  ];
  const fitRows: KVRow[] = [
    { label: "Likelihood ratio test (vs. intercept only)", section: true },
    { label: model === "quasi" ? "Chi-square ÷ dispersion, df" : "Chi-square, df", value: `${fmt(r.lrChi2)}, ${r.lrDf}` },
    { label: "P value", value: formatP(r.lrP) },
    { label: "Goodness of fit", section: true },
    { label: "Log likelihood", value: fmt(r.logLik) },
    { label: "Deviance", value: fmt(r.deviance) },
    { label: "Pearson chi-square", value: fmt(r.pearson) },
    { label: "Residual df", value: String(r.dfResid) },
    { label: "Dispersion (Pearson chi-square ÷ df)", value: fmt(r.dispersion) },
  ];
  if (model !== "negbin") {
    fitRows.push({ label: "Deviance test P value (small: more spread than Poisson)", value: formatP(r.devianceP) });
  } else {
    fitRows.push(
      { label: "α (overdispersion)", value: `${fmt(r.alpha!)} (SE ${fmt(r.alphaSE!)})` },
      { label: "Is there overdispersion? (α = 0 vs. Poisson)", section: true },
      { label: "Chi-square (boundary corrected)", value: fmt(r.overdispChi2!) },
      { label: "P value", value: formatP(r.overdispP!) },
    );
  }
  fitRows.push(
    { label: "AIC", value: fmt(r.aic) },
    { label: "Data", section: true },
    { label: "Outcome (Y, counts)", value: d.yName },
    ...(d.exposure ? [{ label: "Exposure (log offset)", value: d.eName }] : []),
    { label: "Rows analyzed", value: String(r.n) },
    { label: "Total count", value: fmt(r.total) },
    { label: "Rows left out (a blank value)", value: String(d.dropped) },
    { label: "Model", value: COUNT_MODEL[model] },
    { label: "Method", value: "Maximum likelihood, log link; Wald z tests and CIs" },
  );
  const sig = r.lrP < 0.05;
  const note =
    model === "poisson" && r.dispersion > 1.5
      ? ` The counts vary more than a Poisson model expects (dispersion ${fmt(r.dispersion)}), so P values may be too small; try the negative binomial.`
      : "";
  return {
    tabs: [
      { name: "Parameter estimates", rows: coefRows, columns: Array(7).fill("") },
      { name: "Goodness of fit", rows: fitRows },
    ],
    summary:
      (sig
        ? `Count regression of ${d.yName} on ${d.names.join(", ")}: the predictors significantly predict the counts (likelihood ratio test, ${pEq(r.lrP)}).`
        : `Count regression of ${d.yName} on ${d.names.join(", ")}: the predictors do not significantly predict the counts (likelihood ratio test, ${pEq(r.lrP)}).`) + note,
  };
}

export function pcaAnalysis(_a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error("Choose at least two variables.");
  const n = Math.max(...idx.map((i) => t.datasets[i].values.length));
  const rows: number[][] = [];
  const rowNo: number[] = [];
  for (let r = 0; r < n; r++) {
    const v = idx.map((i) => t.datasets[i].values[r]?.[0]);
    if (v.every((u) => u != null && Number.isFinite(u))) {
      rows.push(v as number[]);
      rowNo.push(r + 1);
    }
  }
  const r = pca(rows);
  const names = idx.map((i) => label(t, i));
  const pcs = r.eigenvalues.map((_, c) => `PC${c + 1}`);
  const keep = r.eigenvalues.filter((v) => v > 1).length;
  const eig: KVRow[] = [
    { label: "Component", section: true, values: ["Eigenvalue", "Proportion of variance", "Cumulative proportion"] },
    ...pcs.map((p, c) => ({ label: p, values: [fmt(r.eigenvalues[c]), `${fmt(100 * r.proportion[c])}%`, `${fmt(100 * r.cumulative[c])}%`] })),
    { label: "Components with eigenvalue above 1 (Kaiser)", value: String(keep) },
    { label: "Method", value: "Standardized variables (correlation matrix)" },
    { label: "Rows analyzed", value: String(r.n) },
  ];
  const load: KVRow[] = [
    { label: "Variable", section: true, values: pcs },
    ...names.map((nm, j) => ({ label: nm, values: r.loadings[j].map((v) => fmt(v)) })),
  ];
  const vec: KVRow[] = [
    { label: "Variable", section: true, values: pcs },
    ...names.map((nm, j) => ({ label: nm, values: r.eigenvectors[j].map((v) => fmt(v)) })),
  ];
  const scores: KVRow[] = [
    { label: "Row", section: true, values: pcs },
    ...r.scores.map((s, k) => ({ label: String(rowNo[k]), values: s.map((v) => fmt(v)) })),
  ];
  return {
    tabs: [
      { name: "Eigenvalues", rows: eig, columns: ["", "", ""] },
      { name: "Loadings", rows: load, columns: pcs },
      { name: "Eigenvectors", rows: vec, columns: pcs },
      { name: "PC scores", rows: scores, columns: pcs },
    ],
    summary: `PC1 explains ${fmt(100 * r.proportion[0])}% of the variance${pcs.length > 1 ? ` and the first two components together ${fmt(100 * r.cumulative[1])}%` : ""}. ${keep} component${keep === 1 ? " has" : "s have"} an eigenvalue above 1.`,
  };
}

export function demingAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose a data set.");
  const lambda = a.options.demingRatio && a.options.demingRatio > 0 ? a.options.demingRatio : 1;
  const names = idx.map((i) => label(t, i));
  const res = idx.map((i) => {
    const x: number[] = [];
    const y: number[] = [];
    t.datasets[i].values.forEach((row, r) => {
      const xv = t.x[r];
      if (xv == null || !Number.isFinite(xv)) return;
      for (const v of row) if (v != null && Number.isFinite(v)) {
        x.push(xv);
        y.push(v);
      }
    });
    try {
      return demingRegression(x, y, lambda);
    } catch {
      return null;
    }
  });
  if (res.every((r) => !r)) throw new Error("Deming regression needs at least three X and Y pairs.");
  const v = (g: (r: NonNullable<(typeof res)[number]>) => string) => res.map((r) => (r ? g(r) : ""));
  const rows: KVRow[] = [
    { label: "Best-fit values", section: true },
    { label: "Slope", values: v((r) => `${fmt(r.slope)} ± ${fmt(r.slopeSE)}`) },
    { label: "Y-intercept", values: v((r) => `${fmt(r.intercept)} ± ${fmt(r.interceptSE)}`) },
    { label: "95% Confidence Intervals", section: true },
    { label: "Slope", values: v((r) => `${fmt(r.slopeCI[0])} to ${fmt(r.slopeCI[1])}`) },
    { label: "Y-intercept", values: v((r) => `${fmt(r.interceptCI[0])} to ${fmt(r.interceptCI[1])}`) },
    { label: "Do the methods agree?", section: true },
    { label: "P value, slope = 1", values: v((r) => formatP(r.pSlope1)) },
    { label: "P value, intercept = 0", values: v((r) => formatP(r.pIntercept0)) },
    { label: "Method", section: true },
    { label: "Ratio of error variances (Y / X)", values: res.map(() => fmt(lambda)) },
    { label: "Standard errors", values: res.map(() => "Jackknife") },
    { label: "Number of pairs", values: v((r) => String(r.n)) },
  ];
  const first = res.find(Boolean)!;
  return {
    tabs: [{ name: "Table of results", columns: names, rows }],
    curves: res.flatMap((r, k) =>
      r ? [{ datasetIndex: idx[k], f: (x: number) => r.intercept + r.slope * x, spec: { kind: "line" as const, slope: r.slope, intercept: r.intercept } }] : [],
    ),
    summary: `Deming regression: slope ${fmt(first.slope)} (95% CI ${fmt(first.slopeCI[0])} to ${fmt(first.slopeCI[1])}), intercept ${fmt(first.intercept)}. Both X and Y are treated as measured with error.`,
  };
}

export function coxAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 3) throw new Error("Choose the time variable, the event variable (1 = event, 0 = censored) and at least one predictor.");
  const ids = idx.map((i) => t.datasets[i].id);
  const ti = idx[Math.max(0, ids.indexOf(a.options.timeVar ?? ""))];
  const evDefault = idx.find((i) => i !== ti)!;
  const ei = a.options.eventVar && ids.includes(a.options.eventVar) && a.options.eventVar !== t.datasets[ti].id ? idx[ids.indexOf(a.options.eventVar)] : evDefault;
  const xi = idx.filter((i) => i !== ti && i !== ei);
  if (!xi.length) throw new Error("Choose at least one predictor besides the time and event variables.");
  const n = Math.max(...idx.map((i) => t.datasets[i].values.length));
  const time: number[] = [];
  const event: number[] = [];
  const x: number[][] = [];
  let dropped = 0;
  for (let r = 0; r < n; r++) {
    const v = [ti, ei, ...xi].map((i) => t.datasets[i].values[r]?.[0]);
    if (v.every((u) => u == null)) continue;
    if (v.some((u) => u == null || !Number.isFinite(u))) {
      dropped++;
      continue;
    }
    time.push(v[0] as number);
    event.push(v[1] as number);
    x.push(v.slice(2) as number[]);
  }
  const names = xi.map((i) => label(t, i));
  const r = coxRegression(time, event, x, names);
  const coefRows: KVRow[] = [
    { label: "Predictor", section: true, values: ["β (log hazard ratio)", "Std. error", "Hazard ratio", "95% CI of hazard ratio", "z", "P value", ""] },
    ...r.coefs.map((c) => ({
      label: c.name,
      values: [fmt(c.beta), fmt(c.se), fmt(c.hr), `${fmt(c.hrCI[0])} to ${fmt(c.hrCI[1])}`, fmt(c.z), formatP(c.p), pStars(c.p)],
    })),
  ];
  const fit: KVRow[] = [
    { label: "Likelihood ratio test (vs. no predictors)", section: true },
    { label: "Chi-square, df", value: `${fmt(r.lrChi2)}, ${r.lrDf}` },
    { label: "P value", value: formatP(r.lrP) },
    { label: "Partial log likelihood", value: fmt(r.logLik) },
    { label: "Partial log likelihood, no predictors", value: fmt(r.logLikNull) },
    { label: "Data", section: true },
    { label: "Time variable", value: label(t, ti) },
    { label: "Event variable (1 = event, 0 = censored)", value: label(t, ei) },
    { label: "Subjects analyzed", value: String(r.n) },
    { label: "Events", value: String(r.events) },
    { label: "Rows left out (a blank value)", value: String(dropped) },
    { label: "Method", value: "Partial likelihood, Breslow ties; Wald z tests and CIs" },
  ];
  return {
    tabs: [
      { name: "Parameter estimates", rows: coefRows, columns: Array(7).fill("") },
      { name: "Model", rows: fit },
    ],
    summary: `Cox proportional hazards regression: ${r.coefs.map((c) => `${c.name} HR ${fmt(c.hr)} (${pEq(c.p)})`).join("; ")}. Hazard ratios are per one-unit increase.`,
  };
}
