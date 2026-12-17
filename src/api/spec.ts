/**
 * The plain-JSON description of a project that the LDGraph API and MCP server take.
 *
 * It is written for people and language models to type by hand: tables as lists of
 * numbers, analyses and graphs by name. `buildProject` turns it into a real project
 * (model/types.ts) with the same factories the app uses, so a project made here opens
 * in the app exactly as if it had been typed in.
 */
import type { AnalysisOptions, AnalysisType, ErrorBarKind, GraphOptions, TableKind, YFormat } from '../model/types';

export type Num = number | null;

export interface DataSetSpec {
  /** The column title, such as "Control" or "Drug". */
  title?: string;
  /**
   * The values, one per row. For tables with replicates (XY, Grouped, Nested) each row
   * may be a list of replicates instead; for tables entered as means (see `entry`) each
   * row is the summary, such as [mean, SD, n]. On a Multiple variables table a column may
   * hold text labels instead (such as "North"), which makes it a category column.
   */
  values?: (Num | string | Num[])[];
  /** Survival tables only: each subject's time, and whether the event happened (1) or the subject was censored (0). */
  times?: Num[];
  events?: Num[];
}

export interface TableSpec {
  name?: string;
  type: TableKind;
  /** XY and Survival tables: the X column's title, such as "Dose (mg/kg)" or "Days". */
  x_title?: string;
  /** XY tables: one X value per row. */
  x?: Num[];
  /** Grouped, Contingency and Parts of whole tables: one title per row. */
  row_titles?: string[];
  /** Tables entered as summaries instead of every value (XY, Column and Grouped tables). */
  entry?: YFormat;
  data_sets: DataSetSpec[];
}

/** A table by its name, or by its position in `tables` (counting from 0). */
export type TableRef = string | number;

export interface AnalysisSpec {
  table?: TableRef;
  type: AnalysisType;
  /** Data sets to analyze, by title or letter (A, B, C…). All of them when absent. */
  data_sets?: (string | number)[];
  name?: string;
  options?: AnalysisOptions;
}

export interface GraphSpec {
  table?: TableRef;
  /** A graph type id from the guide, such as "bars", "dots", "box", "connected" or "km". The table's usual graph when absent. */
  type?: string;
  title?: string;
  x_title?: string;
  y_title?: string;
  error_bars?: ErrorBarKind;
  /**
   * Significance brackets and fitted curves come from an analysis of the same table: by
   * its name or position in `analyses`. When absent, the first analysis of the table that
   * can be drawn is used; false draws none.
   */
  analysis?: TableRef | false;
  /** Any other graph setting, as the app stores it (see the guide). */
  options?: Partial<GraphOptions>;
}

export interface ProjectSpec {
  title?: string;
  notes?: string;
  tables: TableSpec[];
  analyses?: AnalysisSpec[];
  /** Graphs to draw. One graph of each table, in its usual style, when absent. */
  graphs?: GraphSpec[];
}

/** A request that can't be built, with a message the caller can act on. */
export class SpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpecError';
  }
}

/** Caps that keep one request small and fast. Bigger projects belong in the app. */
export const LIMITS = {
  tables: 20,
  analyses: 40,
  graphs: 40,
  dataSets: 104,
  values: 100_000,
  text: 2_000,
} as const;
