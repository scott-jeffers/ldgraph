/**
 * Transform and normalize: data processing that makes a new data table from an existing
 * one. The new table is an ordinary table (it does not follow later edits of the source).
 */
import type { Cell, DataTable } from "./types";
import { uid } from "./ids";

export type YTransform =
  | "log10"
  | "ln"
  | "square"
  | "sqrt"
  | "reciprocal"
  | "exp10"
  | "exp"
  | "abs"
  | "times"
  | "plus"
  | "logit"
  | "arcsinSqrt";
export type XTransform = "none" | "log10" | "ln" | "reciprocal" | "times";

export const Y_TRANSFORMS: { v: YTransform; name: string; needsK?: boolean }[] =
  [
    { v: "log10", name: "Y = log10(Y)" },
    { v: "ln", name: "Y = ln(Y)" },
    { v: "exp10", name: "Y = 10^Y" },
    { v: "exp", name: "Y = e^Y" },
    { v: "square", name: "Y = Y²" },
    { v: "sqrt", name: "Y = √Y" },
    { v: "reciprocal", name: "Y = 1/Y" },
    { v: "abs", name: "Y = |Y|" },
    { v: "logit", name: "Y = ln(Y / (1 − Y)), for fractions" },
    { v: "arcsinSqrt", name: "Y = arcsin(√Y), for fractions" },
    { v: "times", name: "Y = Y × K", needsK: true },
    { v: "plus", name: "Y = Y + K", needsK: true },
  ];

export const X_TRANSFORMS: { v: XTransform; name: string; needsK?: boolean }[] =
  [
    { v: "none", name: "Leave X as it is" },
    { v: "log10", name: "X = log10(X)" },
    { v: "ln", name: "X = ln(X)" },
    { v: "reciprocal", name: "X = 1/X" },
    { v: "times", name: "X = X × K", needsK: true },
  ];

/** Values a function can't take (log of 0, square root of −1) become blank cells. */
function apply(f: (v: number) => number, v: Cell): Cell {
  if (v === null || !Number.isFinite(v)) return null;
  const r = f(v);
  // 12 significant digits drops floating-point noise such as 49.999999999999986.
  return Number.isFinite(r) ? Number(r.toPrecision(12)) : null;
}

function yFn(op: YTransform, k: number): (v: number) => number {
  switch (op) {
    case "log10":
      return Math.log10;
    case "ln":
      return Math.log;
    case "exp10":
      return (v) => 10 ** v;
    case "exp":
      return Math.exp;
    case "square":
      return (v) => v * v;
    case "sqrt":
      return Math.sqrt;
    case "reciprocal":
      return (v) => 1 / v;
    case "abs":
      return Math.abs;
    case "logit":
      return (v) => Math.log(v / (1 - v));
    case "arcsinSqrt":
      return (v) => Math.asin(Math.sqrt(v));
    case "times":
      return (v) => v * k;
    case "plus":
      return (v) => v + k;
  }
}

function xFn(op: XTransform, k: number): (v: number) => number {
  switch (op) {
    case "none":
      return (v) => v;
    case "log10":
      return Math.log10;
    case "ln":
      return Math.log;
    case "reciprocal":
      return (v) => 1 / v;
    case "times":
      return (v) => v * k;
  }
}

function copyTable(
  t: DataTable,
  name: string,
  datasetIds: string[],
): DataTable {
  return {
    ...structuredClone(t),
    id: uid("tbl"),
    name,
    datasets: t.datasets
      .filter((d) => datasetIds.includes(d.id))
      .map((d) => ({ ...structuredClone(d), id: uid("ds") })),
  };
}

export function transformTable(
  t: DataTable,
  datasetIds: string[],
  y: YTransform,
  yK: number,
  x: XTransform = "none",
  xK = 1,
): DataTable {
  const out = copyTable(t, `Transform of ${t.name}`, datasetIds);
  const f = yFn(y, yK);
  for (const d of out.datasets)
    d.values = d.values.map((row) => row.map((v) => apply(f, v)));
  if (t.kind === "xy" && x !== "none") {
    const g = xFn(x, xK);
    out.x = out.x.map((v) => apply(g, v));
  }
  return out;
}

export interface NormalizeOptions {
  /** What 0% means: the smallest value in each data set, zero, or a typed value. */
  zero: "min" | "zero" | number;
  /** What 100% means: the largest value in each data set, or a typed value. */
  hundred: "max" | number;
  /** Results as percent (0 to 100) or fraction (0 to 1). */
  as: "percent" | "fraction";
}

/**
 * Normalize each data set so the chosen baseline is 0% and the chosen top is 100%.
 * With replicates, the smallest and largest are of the row means, so one noisy replicate
 * does not set the scale.
 */
export function normalizeTable(
  t: DataTable,
  datasetIds: string[],
  o: NormalizeOptions,
): DataTable {
  const out = copyTable(t, `Normalize of ${t.name}`, datasetIds);
  const scale = o.as === "percent" ? 100 : 1;
  for (const d of out.datasets) {
    const means = d.values
      .map((row, r) => {
        const xs = row.filter(
          (v, k): v is number =>
            v !== null && Number.isFinite(v) && !d.excluded?.[r]?.[k],
        );
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
      })
      .filter((v): v is number => v !== null);
    if (!means.length) continue;
    const lo =
      o.zero === "min" ? Math.min(...means) : o.zero === "zero" ? 0 : o.zero;
    const hi = o.hundred === "max" ? Math.max(...means) : o.hundred;
    const span = hi - lo;
    d.values = d.values.map((row) =>
      row.map((v) =>
        span === 0 ? null : apply((y) => ((y - lo) / span) * scale, v),
      ),
    );
  }
  return out;
}
