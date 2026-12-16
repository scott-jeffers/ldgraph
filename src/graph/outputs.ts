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
