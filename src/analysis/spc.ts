/** Control charts with process capability, and gauge R&R. Methods are cited in src/stats/spc.ts. */
import type { Analysis, DataTable } from "../model/types";
import { flatValues } from "../model/factory";
import { clean } from "../stats/descriptive";
import { fmt, formatP, pStars } from "../stats/format";
import { RULE_TEXT, capability, controlChart, gaugeRR, type ChartPanel, type ControlChart } from "../stats/spc";
import { label, type AnalysisOutput, type KVRow, type ResultTab } from "./output";

/** Plain data the control chart tab draws, so results can cross from a Web Worker. */
export interface SpcSpec {
  charts: { name: string; chart: ControlChart; lsl?: number; usl?: number }[];
}

const CHART_NAMES = {
  imr: "Individuals and moving range (I-MR)",
  xbarr: "Mean and range (X̄-R)",
  xbars: "Mean and SD (X̄-S)",
} as const;
const RULE_SETS = {
  limits: "Points beyond the 3-sigma limits only",
  we: "Western Electric rules (1, 5, 6 and eight in a row on one side)",
  nelson: "All eight Nelson rules",
} as const;

const num = (v: number | undefined) => (v != null && Number.isFinite(v) ? v : undefined);
const pct = (v: number) => `${fmt(100 * v)}%`;

function panelRows(p: ChartPanel): KVRow[] {
  return [
    { label: `${p.stat} chart`, section: true },
    { label: "Center line", value: fmt(p.center) },
    { label: "Upper control limit (UCL)", value: fmt(p.ucl) },
    { label: "Lower control limit (LCL)", value: p.lcl == null ? "None" : fmt(p.lcl) },
  ];
}

export function spcAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const n = Math.max(1, Math.round(a.options.spcSubgroup ?? 1));
  const kind = a.options.spcChart ?? "auto";
  const rules = a.options.spcRules ?? "we";
  const lsl = num(a.options.specLSL);
  const usl = num(a.options.specUSL);
  const target = num(a.options.specTarget);
  const tabs: ResultTab[] = [];
  const spec: SpcSpec = { charts: [] };
  const summaries: string[] = [];
  const multi = idx.length > 1;
  for (const i of idx) {
    const name = label(t, i);
    const values = clean(flatValues(t.datasets[i]));
    const chart = controlChart(values, n, kind === "imr" && n > 1 ? "imr" : kind, rules);
    spec.charts.push({ name, chart, lsl, usl });
    const suffix = multi ? `: ${name}` : "";
    const unit = chart.kind === "imr" ? "Point" : "Subgroup";
    const loc = chart.location.flags;
    const dsp = chart.dispersion.flags;
    const rows: KVRow[] = [
      { label: "Chart", section: true },
      { label: "Type", value: CHART_NAMES[chart.kind] },
      { label: chart.kind === "imr" ? "Values" : "Subgroups", value: String(chart.subgroups) },
      ...(chart.kind === "imr" ? [] : [{ label: "Values per subgroup", value: String(chart.n) }]),
      ...(chart.leftOver ? [{ label: "Values left out (an incomplete last subgroup)", value: String(chart.leftOver) }] : []),
      { label: "Mean", value: fmt(chart.mean) },
      { label: "Within-subgroup SD (short term)", value: fmt(chart.sigmaWithin) },
      { label: "Overall SD (long term)", value: fmt(chart.sigmaOverall) },
      { label: "SD estimated from", value: chart.kind === "imr" ? "Mean moving range ÷ d2" : chart.kind === "xbarr" ? "Mean range ÷ d2" : "Mean SD ÷ c4" },
      ...panelRows(chart.location),
      ...panelRows(chart.dispersion),
      { label: "Out-of-control signals", section: true },
      { label: "Rules checked", value: RULE_SETS[rules] },
      { label: `${chart.location.stat} chart`, value: loc.length ? `${loc.length} ${loc.length === 1 ? unit.toLowerCase() : unit.toLowerCase() + "s"}` : "None" },
      { label: `${chart.dispersion.stat} chart`, value: dsp.length ? `${dsp.length} ${dsp.length === 1 ? unit.toLowerCase() : unit.toLowerCase() + "s"}` : "None" },
      ...loc.map((f) => ({ label: `${unit} ${f.i + 1}`, value: f.rules.map((r) => RULE_TEXT[r]).join("; ") })),
      ...dsp.map((f) => ({ label: `${unit} ${f.i + 1} (${chart.dispersion.stat.toLowerCase()})`, value: RULE_TEXT[1] })),
    ];
    tabs.push({ name: `Control limits${suffix}`, rows });
    const signals = loc.length + dsp.length;
    let capText = "";
    if (lsl != null || usl != null) {
      const c = capability(chart.kind === "imr" ? values : values.slice(0, chart.subgroups * chart.n), chart.sigmaWithin, lsl, usl, target);
      const ci = (v: [number, number]) => `${fmt(v[0])} to ${fmt(v[1])}`;
      const cap: KVRow[] = [
        { label: "Specification", section: true },
        { label: "Lower specification limit (LSL)", value: c.lsl == null ? "None" : fmt(c.lsl) },
        { label: "Upper specification limit (USL)", value: c.usl == null ? "None" : fmt(c.usl) },
        ...(c.target != null ? [{ label: "Target", value: fmt(c.target) }] : []),
        { label: "Within (short-term) capability", section: true, values: ["Index", "95% CI"] },
        ...(c.cp != null ? [{ label: "Cp", values: [fmt(c.cp), ci(c.cpCI!)] }] : []),
        ...(c.cpl != null ? [{ label: "CPL", values: [fmt(c.cpl), ""] }] : []),
        ...(c.cpu != null ? [{ label: "CPU", values: [fmt(c.cpu), ""] }] : []),
        { label: "Cpk", values: [fmt(c.cpk), ci(c.cpkCI)] },
        { label: "Overall (long-term) performance", section: true, values: ["Index", "95% CI"] },
        ...(c.pp != null ? [{ label: "Pp", values: [fmt(c.pp), ""] }] : []),
        { label: "Ppk", values: [fmt(c.ppk), ci(c.ppkCI)] },
        ...(c.cpm != null ? [{ label: "Cpm (Taguchi, around the target)", values: [fmt(c.cpm), ""] }] : []),
        { label: "Outside the specification", section: true },
        { label: "Observed", value: pct(c.observedOut) },
        { label: "Expected, within SD (ppm)", value: fmt(c.ppmWithin) },
        { label: "Expected, overall SD (ppm)", value: fmt(c.ppmOverall) },
        { label: "Method", section: true },
        { label: "Distribution", value: "Normal; check the histogram or a normality test first" },
        { label: "Confidence intervals", value: "Cp from the chi-square distribution; Cpk and Ppk by Bissell's approximation" },
      ];
      tabs.push({ name: `Capability${suffix}`, rows: cap, columns: ["", ""] });
      capText = ` Cpk ${fmt(c.cpk)} (95% CI ${ci(c.cpkCI)}).`;
    }
    summaries.push(
      signals
        ? `${name}: ${signals} out-of-control ${signals === 1 ? "signal" : "signals"} on the control chart.${capText}`
        : `${name}: in statistical control, with no out-of-control signals.${capText}`,
    );
  }
  tabs.unshift({ name: "Control chart", kind: "spc", rows: [{ label: "The control chart is drawn in LDGraph.", value: "" }] });
  return { tabs, summary: summaries.join(" "), spc: spec };
}

/** Values of a column as text keys, using category level names for text columns. */
function keys(t: DataTable, id: string, n: number): (string | null)[] {
  const d = t.datasets.find((x) => x.id === id)!;
  return Array.from({ length: n }, (_, r) => {
    const v = d.values[r]?.[0];
    if (v == null || !Number.isFinite(v as number)) return null;
    return d.levels ? (d.levels[(v as number) - 1] ?? String(v)) : String(v);
  });
}

/** Default roles: a text column or one with few values is the operator, the column with most distinct whole numbers the part. */
export function gaugeRoles(t: DataTable, ids: string[]): { part?: string; operator?: string; y?: string } {
  const info = ids.map((id) => {
    const d = t.datasets.find((x) => x.id === id)!;
    const vals = d.values.map((r) => r[0]).filter((v): v is number => v != null && Number.isFinite(v as number));
    const distinct = new Set(vals).size;
    return { id, text: !!d.levels, distinct, whole: vals.every((v) => Number.isInteger(v)) };
  });
  const operator = info.find((x) => x.text)?.id ?? info.filter((x) => x.whole).sort((a, b) => a.distinct - b.distinct)[0]?.id;
  const part = info.filter((x) => x.id !== operator && (x.text || x.whole)).sort((a, b) => b.distinct - a.distinct)[0]?.id;
  const y = info.find((x) => x.id !== operator && x.id !== part && !x.text)?.id;
  return { part, operator, y };
}

export function gaugeAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const ids = idx.map((i) => t.datasets[i].id);
  const guess = gaugeRoles(t, ids);
  const part = a.options.grrPart && ids.includes(a.options.grrPart) ? a.options.grrPart : guess.part;
  const op = a.options.grrOperator && ids.includes(a.options.grrOperator) ? a.options.grrOperator : guess.operator;
  const yv = a.options.yVar && ids.includes(a.options.yVar) && a.options.yVar !== part && a.options.yVar !== op ? a.options.yVar : guess.y;
  if (!part || !op || !yv || new Set([part, op, yv]).size < 3) throw new Error("Choose three columns: the part, the operator and the measurement.");
  const n = Math.max(...[part, op, yv].map((id) => t.datasets.find((d) => d.id === id)!.values.length));
  const P = keys(t, part, n);
  const O = keys(t, op, n);
  const Y = t.datasets.find((d) => d.id === yv)!.values.map((r) => r[0]);
  const rows = Array.from({ length: n }, (_, r) => r).filter((r) => P[r] != null && O[r] != null && Number.isFinite(Y[r] as number));
  const tol = num(a.options.grrTolerance);
  const g = gaugeRR(
    rows.map((r) => P[r]!),
    rows.map((r) => O[r]!),
    rows.map((r) => Y[r] as number),
    tol && tol > 0 ? tol : undefined,
  );
  const pName = label(t, t.datasets.findIndex((d) => d.id === part));
  const oName = label(t, t.datasets.findIndex((d) => d.id === op));
  const yName = label(t, t.datasets.findIndex((d) => d.id === yv));
  const anova: KVRow[] = [
    { label: "Source of variation", section: true, values: ["SS", "DF", "MS", "F", "P value", ""] },
    ...g.anova.map((s) => ({
      label: s.name === "Part" ? pName : s.name === "Operator" ? oName : s.name === "Part × Operator" ? `${pName} × ${oName}` : s.name,
      values: [fmt(s.ss), String(s.df), Number.isFinite(s.ms) ? fmt(s.ms) : "", s.F != null ? fmt(s.F) : "", s.p != null ? formatP(s.p) : "", s.p != null ? pStars(s.p) : ""],
    })),
    { label: "Design", section: true },
    { label: "Parts", value: String(g.parts) },
    { label: "Operators", value: String(g.operators) },
    { label: "Measurements of each part by each operator", value: String(g.reps) },
    ...(g.operators > 1
      ? [{ label: "Interaction", value: g.pooled ? `P = ${fmt(g.interactionP)} > 0.25, so pooled with repeatability` : `P = ${fmt(g.interactionP)}, kept in the model` }]
      : []),
  ];
  const grr = g.sources[0];
  const comp: KVRow[] = [
    { label: "Source", section: true, values: ["Variance", "SD", "% contribution", "% study variation", ...(tol ? ["% tolerance"] : [])] },
    ...g.sources.map((s) => ({
      label: s.name === "Operator" ? oName : s.name === "Part × Operator" ? `${pName} × ${oName}` : s.name,
      values: [fmt(s.variance), fmt(s.sd), pct(s.contribution), pct(s.studyVar), ...(tol ? [s.tolerance != null ? pct(s.tolerance) : ""] : [])],
    })),
    { label: "Verdict", section: true },
    { label: "Number of distinct categories", value: Number.isFinite(g.ndc) ? String(g.ndc) : "∞" },
    {
      label: "Measurement system",
      value: grr.studyVar < 0.1 ? "Acceptable (under 10% of study variation)" : grr.studyVar <= 0.3 ? "Marginal (10% to 30% of study variation)" : "Not acceptable (over 30% of study variation)",
    },
    { label: "Method", value: "ANOVA method (AIAG); study variation is 6 SD" },
  ];
  return {
    tabs: [
      { name: "Variance components", rows: comp, columns: Array(tol ? 5 : 4).fill("") },
      { name: "ANOVA", rows: anova, columns: Array(6).fill("") },
    ],
    summary: `${yName}: the measurement system (gauge R&R) is ${pct(grr.studyVar)} of the study variation${tol ? ` and ${pct(grr.tolerance!)} of the tolerance` : ""}, with ${Number.isFinite(g.ndc) ? g.ndc : "∞"} distinct categories.`,
  };
}
