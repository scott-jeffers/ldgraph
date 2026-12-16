import type { AnalysisType, TableKind } from '../model/types';

export interface AnalysisDef {
  type: AnalysisType;
  name: string;
  group: string;
  blurb: string;
  tables: TableKind[];
  minSets: number;
  maxSets?: number;
  /** What a graph of the same table can show from this analysis. */
  draws?: 'comparisons' | 'curve';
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
    draws: 'comparisons',
  },
  {
    type: 'anova1',
    name: 'One-way ANOVA',
    group: 'Column analyses',
    blurb: 'Compare three or more means, with Tukey multiple comparisons and tests for equal variances.',
    tables: ['column'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'nonparam',
    name: 'Mann-Whitney and Kruskal-Wallis',
    group: 'Column analyses',
    blurb: 'Rank-based comparisons that do not assume a Gaussian distribution. Two groups: Mann-Whitney or Wilcoxon. More: Kruskal-Wallis or Friedman, with Dunn.',
    tables: ['column'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'normality',
    name: 'Normality and lognormality tests',
    group: 'Column analyses',
    blurb: "D'Agostino-Pearson, Anderson-Darling, Shapiro-Wilk and Kolmogorov-Smirnov tests of whether each data set looks Gaussian.",
    tables: ['column'],
    minSets: 1,
  },
  {
    type: 'correlation',
    name: 'Correlation',
    group: 'Column analyses',
    blurb: 'Pearson or Spearman correlation between every pair of columns, matched by row.',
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
    draws: 'curve',
  },
  {
    type: 'nonlin',
    name: 'Nonlinear regression (curve fit)',
    group: 'XY analyses',
    blurb: 'Fit dose-response, exponential, enzyme kinetics and other curves by least squares.',
    tables: ['xy'],
    minSets: 1,
    draws: 'curve',
  },
  {
    type: 'interpolate',
    name: 'Interpolate a standard curve',
    group: 'XY analyses',
    blurb: 'Fit a curve to the standards, then read X for unknowns: Y values entered on rows with an empty X.',
    tables: ['xy'],
    minSets: 1,
    maxSets: 1,
    draws: 'curve',
  },
  {
    type: 'correlation',
    name: 'Correlation',
    group: 'XY analyses',
    blurb: 'Pearson or Spearman correlation between X and each Y data set. Every replicate counts as a point.',
    tables: ['xy'],
    minSets: 1,
  },
  {
    type: 'auc',
    name: 'Area under curve',
    group: 'XY analyses',
    blurb: 'Total area and peaks above a baseline, by the trapezoid rule on the mean of each X, with a standard error from the replicates.',
    tables: ['xy'],
    minSets: 1,
  },
];

/** Listed so users can see what is coming; not yet selectable. */
export const PLANNED: { group: string; names: string[] }[] = [
  { group: 'Column analyses', names: ['Nested t test'] },
  { group: 'Grouped analyses', names: ['Two-way ANOVA', 'Multiple t tests'] },
  { group: 'Survival analyses', names: ['Kaplan-Meier with log-rank'] },
];

/** The definition for an analysis type; when a type works on several table kinds, the one for this kind. */
export function analysisDef(type: AnalysisType, kind?: TableKind): AnalysisDef {
  return ANALYSES.find((a) => a.type === type && (!kind || a.tables.includes(kind))) ?? ANALYSES.find((a) => a.type === type)!;
}

export function draws(type: AnalysisType): AnalysisDef['draws'] {
  return ANALYSES.find((a) => a.type === type)?.draws;
}
