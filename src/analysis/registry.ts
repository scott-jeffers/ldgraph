import type { AnalysisType, TableKind } from '../model/types';

export interface AnalysisDef {
  type: AnalysisType;
  name: string;
  group: string;
  blurb: string;
  tables: TableKind[];
  minSets: number;
  maxSets?: number;
}

export const ANALYSES: AnalysisDef[] = [
  {
    type: 'descriptive',
    name: 'Descriptive statistics',
    group: 'Column analyses',
    blurb: 'Mean, SD, SEM, median, quartiles and the 95% confidence interval of each data set.',
    tables: ['column'],
    minSets: 1,
  },
  {
    type: 'ttest',
    name: 't test',
    group: 'Column analyses',
    blurb: 'Compare the means of two data sets: unpaired, Welch (unequal SDs) or paired.',
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
  },
  {
    type: 'anova1',
    name: 'One-way ANOVA',
    group: 'Column analyses',
    blurb: 'Compare three or more means, with Tukey multiple comparisons and tests for equal variances.',
    tables: ['column'],
    minSets: 2,
  },
  {
    type: 'linreg',
    name: 'Simple linear regression',
    group: 'XY analyses',
    blurb: 'Fit a straight line to each data set. Every replicate is treated as its own point.',
    tables: ['xy'],
    minSets: 1,
  },
];

/** Listed so users can see what is coming; not yet selectable. */
export const PLANNED: { group: string; names: string[] }[] = [
  { group: 'XY analyses', names: ['Nonlinear regression (curve fit)', 'Interpolate a standard curve', 'Correlation', 'Area under curve'] },
  { group: 'Column analyses', names: ['Normality and lognormality tests', 'Nested t test', 'Mann-Whitney and Kruskal-Wallis'] },
  { group: 'Grouped analyses', names: ['Two-way ANOVA', 'Multiple t tests'] },
  { group: 'Survival analyses', names: ['Kaplan-Meier with log-rank'] },
];

export function analysisDef(type: AnalysisType): AnalysisDef {
  return ANALYSES.find((a) => a.type === type)!;
}
