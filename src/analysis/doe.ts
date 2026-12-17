/** Fit a designed experiment: factorial or response surface models on a Multiple variables table. */
import type { Analysis, DataTable } from "../model/types";
import { fmt, formatP, pStars } from "../stats/format";
import { fitDoe, stationaryPoint, type DoeFit, type DoeModel, type DoeTerm } from "../stats/doe";
import { label, pEq, type AnalysisOutput, type KVRow, type ResultTab } from "./output";

/** Columns a design adds that are not factors or responses. */
export const DOE_SKIP = new Set(["run order", "standard order", "run", "std order", "pattern", "block"]);

/** Plain data the profiler needs to predict, so results can cross from a Web Worker. */
export interface ProfilerSpec {
  factors: { name: string; mid: number; half: number; lo: number; hi: number }[];
  responses: { id: string; name: string; terms: DoeTerm[]; coef: number[]; xtxInv: number[][]; mse: number; dfe: number; min: number; max: number }[];
}

const distinct = (v: number[]) => [...new Set(v.map((x) => +x.toPrecision(12)))].sort((a, b) => a - b);

/** Default roles: few distinct values make a factor, many make a response; design bookkeeping columns are left out. */
export function doeRoles(t: DataTable, ids: string[], chosen?: string[]): { factors: string[]; responses: string[] } {
  const factors: string[] = [];
  const responses: string[] = [];
  for (const id of ids) {
    const d = t.datasets.find((x) => x.id === id);
    if (!d || d.levels || DOE_SKIP.has((d.title || "").trim().toLowerCase())) continue;
    const vals = d.values.map((r) => r[0]).filter((v): v is number => v != null && Number.isFinite(v));
    const isFactor = chosen ? chosen.includes(id) : vals.length > 0 && distinct(vals).length <= 5;
    (isFactor ? factors : responses).push(id);
  }
  return { factors, responses };
}

/**
 * Coding of a factor to −1…+1. Usually its lowest and highest values; for a rotatable central
 * composite design (five symmetric levels with the outer pair farther out) the inner pair is ±1.
 */
export function codingOf(values: number[]): { mid: number; half: number } {
  const lv = distinct(values);
  const lo = lv[0];
  const hi = lv[lv.length - 1];
  const mid = (lo + hi) / 2;
  let half = (hi - lo) / 2 || 1;
  if (lv.length === 5) {
    const inner = (lv[3] - lv[1]) / 2;
    const sym = Math.abs((lv[1] + lv[3]) / 2 - mid) < 1e-9 * Math.max(1, Math.abs(mid)) && Math.abs(lv[2] - mid) < 1e-9 * Math.max(1, Math.abs(mid));
    if (sym && inner > 0 && half / inner > 1.05 && half / inner < 2.6) half = inner;
  }
  return { mid, half };
}

const MODEL_NAME: Record<DoeModel, string> = {
  linear: "Main effects",
  interactions: "Main effects and two-factor interactions",
  quadratic: "Full quadratic (response surface)",
};

export function doeAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const ids = idx.map((i) => t.datasets[i].id);
  const { factors, responses } = doeRoles(t, ids, a.options.doeFactors);
  if (!factors.length) throw new Error("Choose at least one factor: a column of settings, such as temperature or pH.");
  if (!responses.length) throw new Error("Choose at least one response: a column of results measured in each run.");
  const ds = (id: string) => t.datasets.find((d) => d.id === id)!;
  const n = Math.max(...ids.map((id) => ds(id).values.length));
  const fNames = factors.map((id) => label(t, t.datasets.indexOf(ds(id))));
  // Coding from every run that has all its factor settings.
  const setRows: number[] = [];
  for (let r = 0; r < n; r++) if (factors.every((id) => Number.isFinite(ds(id).values[r]?.[0] as number))) setRows.push(r);
  if (setRows.length < 2) throw new Error("Enter the factor settings of each run.");
  const coding = factors.map((id) => codingOf(setRows.map((r) => ds(id).values[r][0] as number)));
  const code = (r: number) => factors.map((id, j) => ((ds(id).values[r][0] as number) - coding[j].mid) / coding[j].half);
  const levels = factors.map((id) => distinct(setRows.map((r) => ds(id).values[r][0] as number)).length);

  const tabs: ResultTab[] = [];
  const spec: ProfilerSpec = {
    factors: factors.map((_, j) => {
      const vals = setRows.map((r) => code(r)[j]);
      return { name: fNames[j], mid: coding[j].mid, half: coding[j].half, lo: Math.min(...vals), hi: Math.max(...vals) };
    }),
    responses: [],
  };
  const summaries: string[] = [];
  const multi = responses.length > 1;
  for (const rid of responses) {
    const rName = label(t, t.datasets.indexOf(ds(rid)));
    const rows = setRows.filter((r) => Number.isFinite(ds(rid).values[r]?.[0] as number));
    const y = rows.map((r) => ds(rid).values[r][0] as number);
    const x = rows.map(code);
    const choice = a.options.doeModel ?? "auto";
    const order: DoeModel[] =
      choice !== "auto" ? [choice] : levels.every((l) => l >= 3) ? ["quadratic", "interactions", "linear"] : ["interactions", "linear"];
    let fit: DoeFit | null = null;
    let kind: DoeModel = order[0];
    let lastErr: unknown = null;
    for (const m of order) {
      try {
        fit = fitDoe(y, x, fNames, m);
        kind = m;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!fit) throw lastErr instanceof Error ? lastErr : new Error("The model could not be fit.");
    const suffix = multi ? `: ${rName}` : "";

    const eff: KVRow[] = [
      { label: "Source of variation", section: true, values: ["SS", "DF", "MS", "F", "P value", ""] },
      { label: "Model", values: [fmt(fit.model.ss), String(fit.model.df), fmt(fit.model.ss / fit.model.df), fmt(fit.model.F), formatP(fit.model.p), pStars(fit.model.p)] },
      ...fit.tests.map((s) => ({ label: s.name, values: [fmt(s.ss), "1", fmt(s.ss), fmt(s.F), formatP(s.p), pStars(s.p)] })),
      { label: "Residual", values: [fmt(fit.sse), String(fit.dfe), fmt(fit.mse), "", "", ""] },
      ...(fit.lackOfFit
        ? [
            { label: "Lack of fit", values: [fmt(fit.lackOfFit.ss), String(fit.lackOfFit.df), fmt(fit.lackOfFit.ss / fit.lackOfFit.df), fmt(fit.lackOfFit.F), formatP(fit.lackOfFit.p), pStars(fit.lackOfFit.p)] },
            { label: "Pure error", values: [fmt(fit.lackOfFit.pureSS), String(fit.lackOfFit.pureDF), fmt(fit.lackOfFit.pureSS / fit.lackOfFit.pureDF), "", "", ""] },
          ]
        : []),
      { label: "Total", values: [fmt(fit.sst), String(fit.n - 1), "", "", "", ""] },
      { label: "Goodness of fit", section: true },
      { label: "R squared", value: fmt(fit.rSquared) },
      { label: "Adjusted R squared", value: fmt(fit.adjRSquared) },
      { label: "Predicted R squared (PRESS)", value: fmt(fit.predRSquared) },
      { label: "Root mean square error", value: fmt(Math.sqrt(fit.mse)) },
      { label: "Model", section: true },
      { label: "Terms", value: MODEL_NAME[kind] },
      { label: "Runs analyzed", value: String(fit.n) },
      { label: "Factors in coded units", value: "−1 at the low setting and +1 at the high setting" },
    ];
    tabs.push({ name: `Effects${suffix}`, rows: eff, columns: Array(6).fill("") });

    const coefRows: KVRow[] = [
      { label: "Term", section: true, values: ["Coefficient (coded)", "Std. error", "95% CI", "t", "P value", ""] },
      ...fit.coef.map((c, j) => ({
        label: j === 0 ? "Intercept" : fit!.terms[j - 1].name,
        values: [fmt(c), fmt(fit!.se[j]), `${fmt(fit!.ci[j][0])} to ${fmt(fit!.ci[j][1])}`, fmt(fit!.t[j]), formatP(fit!.p[j]), pStars(fit!.p[j])],
      })),
      { label: "Coding", section: true },
      ...factors.map((_, j) => ({ label: fNames[j], value: `${fmt(coding[j].mid - coding[j].half)} = −1, ${fmt(coding[j].mid + coding[j].half)} = +1` })),
    ];
    tabs.push({ name: `Coefficients${suffix}`, rows: coefRows, columns: Array(6).fill("") });

    if (kind === "quadratic") {
      const s = stationaryPoint(fit, factors.length);
      if (s) {
        const inside = s.x.every((v, j) => v >= spec.factors[j].lo - 1e-9 && v <= spec.factors[j].hi + 1e-9);
        tabs.push({
          name: `Stationary point${suffix}`,
          rows: [
            { label: "Settings", section: true, values: ["Actual", "Coded"] },
            ...s.x.map((v, j) => ({ label: fNames[j], values: [fmt(coding[j].mid + v * coding[j].half), fmt(v)] })),
            { label: "Result", section: true },
            { label: "Predicted response", value: fmt(s.y) },
            { label: "Kind", value: s.kind === "maximum" ? "Maximum" : s.kind === "minimum" ? "Minimum" : "Saddle point (neither a maximum nor a minimum)" },
            { label: "Inside the experimental region", value: inside ? "Yes" : "No: it lies outside the settings tested, so treat it with caution" },
            { label: "Eigenvalues (canonical analysis)", value: s.eigen.map((v) => fmt(v)).join(", ") },
          ],
          columns: ["", ""],
        });
      }
    }
    const sigTerms = fit.tests.filter((s) => s.p < 0.05).map((s) => s.name);
    summaries.push(
      sigTerms.length
        ? `${rName}: the model explains ${fmt(100 * fit.rSquared)}% of the variation; significant terms are ${sigTerms.join(", ")}.`
        : `${rName}: no term has a significant effect (model ${pEq(fit.model.p)}).`,
    );
    spec.responses.push({ id: rid, name: rName, terms: fit.terms, coef: fit.coef, xtxInv: fit.xtxInv, mse: fit.mse, dfe: fit.dfe, min: Math.min(...y), max: Math.max(...y) });
  }
  tabs.push({ name: "Profiler", kind: "profiler", rows: [{ label: "The prediction profiler is interactive: open this analysis in LDGraph to use it.", value: "" }] });
  return { tabs, summary: summaries.join(" "), profiler: spec };
}
