/**
 * Tables entered as summary data (mean with SD, SEM or CV, optionally with n, or with
 * explicit error values) instead of raw replicates. XY, Column and Grouped tables can
 * use these formats. Each cell row then holds the summary subcolumns in order, e.g.
 * [mean, SD, n].
 */
import type { Cell, DataTable, TableKind, YFormat } from "./types";
import { describe, type Descriptives } from "../stats/descriptive";

export interface FormatInfo {
  /** Menu label. */
  label: string;
  /** Subcolumn headers in the grid. */
  subs: string[];
  /** n is entered, so statistics can be computed. */
  hasN: boolean;
}

export const Y_FORMATS: Record<Exclude<YFormat, "replicates">, FormatInfo> = {
  sdn: { label: "Mean, SD and n", subs: ["Mean", "SD", "N"], hasN: true },
  semn: { label: "Mean, SEM and n", subs: ["Mean", "SEM", "N"], hasN: true },
  cvn: { label: "Mean, %CV and n", subs: ["Mean", "%CV", "N"], hasN: true },
  sd: { label: "Mean and SD", subs: ["Mean", "SD"], hasN: false },
  sem: { label: "Mean and SEM", subs: ["Mean", "SEM"], hasN: false },
  cv: { label: "Mean and %CV", subs: ["Mean", "%CV"], hasN: false },
  pm: {
    label: "Mean with + and − error",
    subs: ["Mean", "+Error", "−Error"],
    hasN: false,
  },
  ul: {
    label: "Mean with upper and lower limits",
    subs: ["Mean", "Upper", "Lower"],
    hasN: false,
  },
};

export const SUMMARY_KINDS: TableKind[] = ["xy", "column", "grouped"];

export function isSummary(t: Pick<DataTable, "yFormat">): boolean {
  return !!t.yFormat && t.yFormat !== "replicates";
}

export function summaryWidth(f: YFormat): number {
  return f === "replicates" ? 1 : Y_FORMATS[f].subs.length;
}

const num = (v: Cell | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** Cell statistics, as read from a summary row. */
export interface SummaryCell {
  mean: number;
  /** Standard deviation, when it can be known. */
  sd: number;
  n: number;
  /** Explicit error values (formats without n, or +/− and limit formats). */
  up?: number;
  down?: number;
  /** Which error the explicit values are, for labels. */
  entered?: "sd" | "sem" | "cv" | "pm" | "ul";
}

export function readSummary(
  f: YFormat,
  row: Cell[] | undefined,
): SummaryCell | null {
  if (!row || f === "replicates" || !num(row[0])) return null;
  const m = row[0];
  const a = num(row[1]) ? row[1] : NaN;
  const b = num(row[2]) ? row[2] : NaN;
  switch (f) {
    case "sdn":
      return { mean: m, sd: a, n: b };
    case "semn":
      return { mean: m, sd: a * Math.sqrt(b), n: b };
    case "cvn":
      return { mean: m, sd: (Math.abs(m) * a) / 100, n: b };
    case "sd":
      return { mean: m, sd: a, n: NaN, up: a, down: a, entered: "sd" };
    case "sem":
      return { mean: m, sd: NaN, n: NaN, up: a, down: a, entered: "sem" };
    case "cv": {
      const s = (Math.abs(m) * a) / 100;
      return { mean: m, sd: s, n: NaN, up: s, down: s, entered: "cv" };
    }
    case "pm":
      return {
        mean: m,
        sd: NaN,
        n: NaN,
        up: a,
        down: Number.isFinite(b) ? b : a,
        entered: "pm",
      };
    case "ul":
      return {
        mean: m,
        sd: NaN,
        n: NaN,
        up: Number.isFinite(a) ? a - m : NaN,
        down: Number.isFinite(b) ? m - b : NaN,
        entered: "ul",
      };
  }
}

/** Graph-ready statistics for one cell, whatever the table's format. */
export interface CellStats extends Descriptives {
  /** Explicit error lengths that override the chosen error bar (summary data without n). */
  up?: number;
  down?: number;
  /** The individual values, empty for summary data. */
  points: number[];
}

export function cellStats(
  t: DataTable,
  setIndex: number,
  row: number,
): CellStats | null {
  const cells = t.datasets[setIndex]?.values[row];
  if (!isSummary(t)) {
    const vals = (cells ?? []).filter(num);
    return vals.length ? { ...describe(vals), points: vals } : null;
  }
  const s = readSummary(t.yFormat!, cells);
  if (!s) return null;
  const n = Number.isFinite(s.n) ? s.n : 1;
  const sem = Number.isFinite(s.n) ? s.sd / Math.sqrt(s.n) : NaN;
  const lo = s.mean - (s.down ?? (Number.isFinite(s.sd) ? s.sd : 0));
  const hi = s.mean + (s.up ?? (Number.isFinite(s.sd) ? s.sd : 0));
  return {
    n,
    mean: s.mean,
    sd: s.sd,
    sem,
    min: Math.min(lo, s.mean),
    max: Math.max(hi, s.mean),
    median: s.mean,
    q1: s.mean,
    q3: s.mean,
    ciLow: NaN,
    ciHigh: NaN,
    cv: NaN,
    sum: s.mean * n,
    up: s.up,
    down: s.down,
    points: [],
  };
}

/** Every row's cell statistics for a column-style table (Column tables: one cell per data set). */
export function columnCellStats(
  t: DataTable,
  setIndex: number,
): CellStats | null {
  if (!isSummary(t)) {
    const vals = t.datasets[setIndex].values.flat().filter(num);
    return vals.length ? { ...describe(vals), points: vals } : null;
  }
  for (let r = 0; r < t.datasets[setIndex].values.length; r++) {
    const c = cellStats(t, setIndex, r);
    if (c) return c;
  }
  return null;
}

/**
 * n values with exactly the given mean and sample SD. Analyses that depend only on means,
 * SDs and sample sizes (t tests, ANOVA, regression) give exactly the same answer on these
 * values as on the original data, so summary tables can use the same code as raw tables.
 */
export function pseudoValues(mean: number, sd: number, n: number): number[] {
  const k = Math.round(n);
  if (!(k >= 1) || !Number.isFinite(mean)) return [];
  if (k === 1 || !Number.isFinite(sd) || sd === 0)
    return Array.from({ length: k }, () => mean);
  // Symmetric offsets with mean 0, scaled so the sample SD is exactly sd.
  const z = Array.from({ length: k }, (_, i) => i - (k - 1) / 2);
  const ss = z.reduce((s, v) => s + v * v, 0);
  const scale = sd * Math.sqrt((k - 1) / ss);
  return z.map((v) => mean + v * scale);
}

/**
 * A copy of a summary table with each cell replaced by values that reproduce its mean,
 * SD and n, for analyses. Formats without n give one value per cell (the mean).
 */
export function expandSummary(t: DataTable): DataTable {
  if (!isSummary(t)) return t;
  const f = t.yFormat!;
  const cells = t.datasets.map((d) =>
    d.values.map((row) => readSummary(f, row)),
  );
  const valuesOf = (s: SummaryCell | null): number[] => {
    if (!s) return [];
    if (Y_FORMATS[f as Exclude<YFormat, "replicates">].hasN)
      return pseudoValues(s.mean, s.sd, s.n);
    return [s.mean];
  };
  if (t.kind === "column") {
    const cols = cells.map((rows) => rows.flatMap(valuesOf));
    const n = Math.max(0, ...cols.map((c) => c.length));
    return {
      ...t,
      yFormat: "replicates",
      replicates: 1,
      datasets: t.datasets.map((d, i) => ({
        ...d,
        values: Array.from({ length: n }, (_, r) => [cols[i][r] ?? null]),
      })),
    };
  }
  const expanded = cells.map((rows) => rows.map(valuesOf));
  const reps = Math.max(1, ...expanded.flat().map((v) => v.length));
  return {
    ...t,
    yFormat: "replicates",
    replicates: reps,
    datasets: t.datasets.map((d, i) => ({
      ...d,
      values: expanded[i].map((v) =>
        Array.from({ length: reps }, (_, k) => v[k] ?? null),
      ),
    })),
  };
}
