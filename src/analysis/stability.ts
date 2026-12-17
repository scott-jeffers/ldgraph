/** Stability and shelf life (ICH Q1E). The method is cited in src/stats/stability.ts. */
import type { Analysis, DataTable } from "../model/types";
import { fmt, formatP, pStars } from "../stats/format";
import { stability } from "../stats/stability";
import { label, pIs, type AnalysisOutput, type KVRow } from "./output";

/** Plain data the shelf-life chart draws, so results can cross from a Web Worker. */
export interface StabilitySpec {
  xTitle: string;
  batches: { name: string; pts: [number, number][]; line: { intercept: number; slope: number } }[];
  /** Confidence bounds sampled along the time axis, per batch (one entry when pooled). */
  bounds: { name: string; x: number[]; lower: number[]; upper: number[] }[];
  lower?: number;
  upper?: number;
  shelfLife: number;
  beyond: boolean;
  level: number;
}

const MODEL_SENTENCE = {
  separate: "Each batch has its own line, as the batches differ in slope.",
  commonSlope: "The batches share a slope but not an intercept.",
  pooled: "All batches are pooled into one line.",
} as const;

const MODEL_TEXT = {
  separate: "Separate slopes and intercepts (batches differ in slope)",
  commonSlope: "Common slope, separate intercepts",
  pooled: "Pooled: one line for all batches",
} as const;

export function stabilityAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (!idx.length) throw new Error("Choose at least one data set.");
  const lo = a.options.stabLower;
  const hi = a.options.stabUpper;
  const lower = lo != null && Number.isFinite(lo) ? lo : undefined;
  const upper = hi != null && Number.isFinite(hi) ? hi : undefined;
  const batches = idx.map((i) => {
    const pts: [number, number][] = [];
    t.datasets[i].values.forEach((row, r) => {
      const x = t.x[r];
      if (x == null || !Number.isFinite(x)) return;
      for (const y of row) if (y != null && Number.isFinite(y)) pts.push([x, y]);
    });
    return { name: label(t, i), pts };
  });
  const r = stability(batches, lower, upper);
  const time = t.xTitle || "Time";
  const tooEarly = !r.beyond && r.shelfLife <= Math.min(...batches.flatMap((b) => b.pts.map((p) => p[0])));
  const pct = `${fmt(100 * r.level)}%`;
  const side = lower != null && upper != null ? "two-sided 95% (97.5% each side)" : lower != null ? "one-sided 95% lower" : "one-sided 95% upper";
  const shelfRows: KVRow[] = [
    { label: "Acceptance criterion", section: true },
    { label: "Lower limit", value: lower == null ? "None" : fmt(lower) },
    { label: "Upper limit", value: upper == null ? "None" : fmt(upper) },
    { label: "Confidence bound", value: side },
    { label: "Model", section: true },
    { label: "Batches", value: String(batches.length) },
    { label: "Model chosen", value: MODEL_TEXT[r.model] },
    { label: "Shelf life", section: true },
    ...r.shelf.map((s) => ({
      label: s.name,
      value: s.beyond ? `Beyond ${fmt(s.time)}` : s.limit ? `${fmt(s.time)} (${s.limit === "lower" ? "lower limit" : "upper limit"})` : fmt(s.time),
    })),
    { label: "Shelf life supported by the data", value: r.beyond ? `Beyond ${fmt(r.shelfLife)}` : fmt(r.shelfLife) },
    { label: "Longest time tested", value: fmt(r.maxTime) },
    {
      label: "Extrapolation",
      value:
        r.shelfLife > r.maxTime
          ? `The estimate goes past the data. ICH Q1E allows a shelf life up to twice the time covered, and at most 12 months beyond it, when the data support it: ${fmt(Math.min(2 * r.maxTime, r.maxTime + 12))} if time is in months.`
          : "Within the times tested",
    },
    { label: "Method", value: r.level > 0.96 ? "ICH Q1E: the earliest time at which the 97.5% confidence bound of the mean meets a limit" : "ICH Q1E: the earliest time at which the 95% confidence bound of the mean meets the limit" },
  ];
  const fits: KVRow[] = [
    { label: "Batch", section: true, values: ["Intercept", "Slope", `At ${fmt(r.maxTime)}`] },
    ...r.lines.map((l) => ({ label: l.name, values: [fmt(l.intercept), fmt(l.slope), fmt(l.intercept + l.slope * r.maxTime)] })),
    { label: "Residual SD", value: fmt(Math.sqrt(r.mse)) },
    { label: "Residual DF", value: String(r.df) },
  ];
  const tabs = [
    { name: "Shelf life", kind: "stability" as const, rows: shelfRows },
    { name: "Shelf life estimate", rows: shelfRows },
    { name: "Lines", rows: fits, columns: ["", "", ""] },
  ];
  if (batches.length > 1) {
    const pool: KVRow[] = [
      { label: "Source of variation", section: true, values: ["SS", "DF", "MS", "F", "P value", ""] },
      ...r.anova.map((s) => ({
        label: s.source,
        values: [fmt(s.ss), String(s.df), Number.isFinite(s.ms) ? fmt(s.ms) : "", s.F != null ? fmt(s.F) : "", s.p != null ? formatP(s.p) : "", s.p != null ? pStars(s.p) : ""],
      })),
      { label: "Decision (pooling level 0.25)", section: true },
      { label: "Equal slopes?", value: r.pSlopes < 0.25 ? `No (${pIs(r.pSlopes)}, below 0.25)` : `Yes (${pIs(r.pSlopes)})` },
      ...(r.pSlopes >= 0.25 ? [{ label: "Equal intercepts?", value: r.pIntercepts < 0.25 ? `No (${pIs(r.pIntercepts)}, below 0.25)` : `Yes (${pIs(r.pIntercepts)})` }] : []),
    ];
    tabs.splice(2, 0, { name: "Poolability", rows: pool, columns: Array(6).fill("") } as never);
  }
  // Bounds along the time axis for the chart.
  const xEnd = Math.max(r.maxTime, r.beyond ? r.maxTime : r.shelfLife) * 1.08 || 1;
  const xs = Array.from({ length: 61 }, (_, k) => (xEnd * k) / 60);
  const bIdx = r.model === "pooled" ? [0] : batches.map((_, i) => i);
  const spec: StabilitySpec = {
    xTitle: time,
    batches: batches.map((b, i) => ({ name: b.name, pts: b.pts, line: r.lines[i] })),
    bounds: bIdx.map((i) => {
      const bb = xs.map((x) => r.bounds(i, x));
      return { name: r.shelf[bIdx.indexOf(i)].name, x: xs, lower: bb.map((v) => v.lower), upper: bb.map((v) => v.upper) };
    }),
    lower,
    upper,
    shelfLife: r.shelfLife,
    beyond: r.beyond,
    level: r.level,
  };
  return {
    tabs,
    stability: spec,
    curves: r.lines.map((l, k) => ({ datasetIndex: idx[k], f: (x: number) => l.intercept + l.slope * x, spec: { kind: "line" as const, slope: l.slope, intercept: l.intercept } })),
    summary:
      (tooEarly
        ? "The confidence bound is already outside the limit at the first time tested, so these data support no shelf life."
        : r.beyond
        ? `The ${pct} confidence bound stays inside the limit beyond ${fmt(r.shelfLife)}.`
        : `Shelf life ${fmt(r.shelfLife)}: where the ${pct} confidence bound of the mean meets the limit.`) + ` ${MODEL_SENTENCE[r.model]}`,
  };
}
