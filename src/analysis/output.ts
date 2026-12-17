import type { DataTable } from '../model/types';
import { letter } from '../model/factory';
import type { LinearRegressionResult } from '../stats/regression';
import { formatP } from '../stats/format';

export interface KVRow {
  label: string;
  value?: string;
  /** Section heading row. */
  section?: boolean;
  /** Values for multi-column result tables. */
  values?: string[];
}

export interface ResultTab {
  name: string;
  /** A tab drawn by its own component instead of a table (the DOE prediction profiler). */
  kind?: 'profiler' | 'spc' | 'stability';
  /** Column headings when the tab is a multi-column table (first column is the row label). */
  columns?: string[];
  rows: KVRow[];
}

export interface Comparison {
  /** Data set indexes in the table. */
  a: number;
  b: number;
  p: number;
}

export interface AnalysisOutput {
  tabs: ResultTab[];
  error?: string;
  comparisons?: Comparison[];
  fits?: { datasetIndex: number; fit: LinearRegressionResult }[];
  /** Fitted curves to draw on XY graphs. `logX` means the equation takes log10(X). */
  curves?: Curve[];
  /** Plain-language one-line summary of the main result. */
  summary?: string;
  /** Designed experiments: what the prediction profiler needs. */
  profiler?: import('./doe').ProfilerSpec;
  /** Control charts: what the chart tab draws. */
  spc?: import('./spc').SpcSpec;
  /** Stability: what the shelf-life chart draws. */
  stability?: import('./stability').StabilitySpec;
}

export function sig(p: number) {
  return p < 0.05 ? 'Yes' : 'No';
}

export function label(t: DataTable, i: number) {
  return t.datasets[i]?.title || `Data set ${letter(i)}`;
}

/** Plain data that rebuilds a curve's functions, so results can cross from a Web Worker. */
export type CurveSpec =
  | { kind: 'model'; model: import('../stats/nonlinear').ModelId; customEq?: string; params: number[]; cov: number[][] | null; df: number; confidence: number }
  | { kind: 'line'; slope: number; intercept: number; reg?: LinearRegressionResult };

export interface Curve {
  datasetIndex: number;
  f: (x: number) => number;
  spec?: CurveSpec;
  logX?: boolean;
  /** Half-width of the 95% confidence band of the fitted line at x, where the fit provides one. */
  band?: (x: number) => number;
  /** A short label for the graph, such as "Y = 2.1X + 0.4, R² = 0.98". */
  label?: string;
}

/** "P = 0.0123" or "P < 0.0001", for summary sentences. */
export function pIs(p: number): string {
  const s = formatP(p);
  return s.startsWith('<') || s.startsWith('>') ? `P ${s}` : `P = ${s}`;
}

/** "P=0.0123" or "P<0.0001", for table cells. */
export function pEq(p: number): string {
  const s = formatP(p);
  return s.startsWith('<') || s.startsWith('>') ? `P${s}` : `P=${s}`;
}
