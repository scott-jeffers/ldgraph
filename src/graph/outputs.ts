import { resultsTable } from '../analysis/resultsGraph';
import type { DataTable, Graph, Project } from "../model/types";
import { runCached as runAnalysis } from "../analysis/cache";
import type { AnalysisOutput } from "../analysis/output";

/** The analysis results a graph draws: significance brackets and fitted curves. */
export function graphOutputs(
  project: Project,
  graph: Graph,
  table: DataTable,
): { comparisons: AnalysisOutput | null; fit: AnalysisOutput | null } {
  const related = project.analyses.filter((a) => a.tableId === table.id);
  const cmp = related.find((a) => a.id === graph.options.comparisonsFrom);
  const fit = related.find((a) => a.id === graph.options.fitFrom);
  return {
    comparisons: cmp ? runAnalysis(cmp, table) : null,
    fit: fit ? runAnalysis(fit, table) : null,
  };
}

/**
 * The table a graph draws: its own, or for a graph of results, the picked results row as a
 * Column table (see analysis/resultsGraph).
 */
export function graphSource(project: Project, graph: Graph, table: DataTable): DataTable {
  const pick = graph.options.fromResults;
  if (!pick) return table;
  const a = project.analyses.find((x) => x.id === pick.analysisId);
  const src = a && project.tables.find((t) => t.id === a.tableId);
  return resultsTable(a ? runAnalysis(a, src) : null, pick, `${graph.id}~results`);
}
