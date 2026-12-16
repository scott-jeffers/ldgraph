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
  /** Needs the individual values, so it can't run on tables entered as mean, SD and n. */
  rawOnly?: boolean;
  /** Makes a new data table (data processing) instead of a results sheet. */
  makesTable?: boolean;
}

export const ANALYSES: AnalysisDef[] = [
  {
    type: 'descriptive',
    name: 'Descriptive statistics',
    group: 'Column analyses',
    blurb: 'Mean, SD, SEM, median, quartiles and the 95% confidence interval of each data set.',
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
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
    blurb: 'Compare three or more means: ordinary, Welch and Brown-Forsythe (unequal SDs) or repeated measures, with Tukey, Dunnett, Games-Howell, Dunnett T3, Bonferroni, Šídák, Holm-Šídák or Fisher LSD comparisons.',
    tables: ['column'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'onesample',
    name: 'One sample t and Wilcoxon test',
    group: 'Column analyses',
    blurb: 'Compare the mean (t test) or median (Wilcoxon signed-rank test) of each data set with a hypothetical value, such as 100%.',
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'nonparam',
    name: 'Mann-Whitney and Kruskal-Wallis',
    group: 'Column analyses',
    blurb: 'Rank-based comparisons that do not assume a Gaussian distribution. Two groups: Mann-Whitney or Wilcoxon. More: Kruskal-Wallis or Friedman, with Dunn.',
    tables: ['column'],
    minSets: 2,
    rawOnly: true,
    draws: 'comparisons',
  },
  {
    type: 'frequency',
    name: 'Frequency distribution',
    group: 'Column analyses',
    blurb: 'Count how many values fall in each bin, as counts, percents or fractions, optionally cumulative. Graph it as a histogram.',
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'outliers',
    name: 'Identify outliers',
    group: 'Column analyses',
    blurb: 'Grubbs test for the most extreme value, repeated until none is left, with a cleaned copy of the data.',
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'roc',
    name: 'ROC curve',
    group: 'Column analyses',
    blurb: 'How well a measurement separates patients from controls: area under the curve, sensitivity and specificity at every cutoff.',
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'blandaltman',
    name: 'Bland-Altman method comparison',
    group: 'Column analyses',
    blurb: 'Do two methods agree? Bias and 95% limits of agreement from the differences between paired measurements.',
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'gof',
    name: 'Chi-square goodness of fit',
    group: 'Column analyses',
    blurb: 'Do observed counts (one category per row) match an expected distribution? Pick the observed counts, then optionally a data set of expected counts or percents.',
    tables: ['column'],
    minSets: 1,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'normality',
    name: 'Normality and lognormality tests',
    group: 'Column analyses',
    blurb: "D'Agostino-Pearson, Anderson-Darling, Shapiro-Wilk and Kolmogorov-Smirnov tests of whether each data set looks Gaussian.",
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'correlation',
    name: 'Correlation',
    group: 'Column analyses',
    blurb: 'Pearson or Spearman correlation between every pair of columns, matched by row.',
    tables: ['column'],
    minSets: 2,
    rawOnly: true,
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
    rawOnly: true,
  },
  {
    type: 'auc',
    name: 'Area under curve',
    group: 'XY analyses',
    blurb: 'Total area and peaks above a baseline, by the trapezoid rule on the mean of each X, with a standard error from the replicates.',
    tables: ['xy'],
    minSets: 1,
  },
  {
    type: 'rowstats',
    name: 'Row statistics',
    group: 'Grouped analyses',
    blurb: 'Mean, SD, SEM and n of every row: of each data set\'s replicates, or across all chosen data sets.',
    tables: ['grouped'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'rowstats',
    name: 'Row statistics',
    group: 'XY analyses',
    blurb: 'Mean, SD, SEM and n at every X: of each data set\'s replicates, or across all chosen data sets.',
    tables: ['xy'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'anova2',
    name: 'Two-way ANOVA',
    group: 'Grouped analyses',
    blurb: 'Tests the row factor, the column factor and their interaction, ordinary or repeated measures, then compares cell or main-effect means with Tukey, Dunnett, Bonferroni, Šídák, Holm-Šídák or Fisher LSD.',
    tables: ['grouped'],
    minSets: 2,
  },
  {
    type: 'multit',
    name: 'Multiple t or Mann-Whitney tests',
    group: 'Grouped analyses',
    blurb: 'One t test or Mann-Whitney test per row comparing two columns, corrected for multiple comparisons.',
    tables: ['grouped'],
    minSets: 2,
    maxSets: 2,
  },
  {
    type: 'survival',
    name: 'Kaplan-Meier with log-rank',
    group: 'Survival analyses',
    blurb: 'Survival curves, median survival, the log-rank and Gehan-Breslow-Wilcoxon tests, and the hazard ratio.',
    tables: ['survival'],
    minSets: 1,
  },
  {
    type: 'contingency',
    name: "Chi-square and Fisher's exact test",
    group: 'Contingency analyses',
    blurb: "Does the outcome depend on the group? Fisher's exact test or chi-square, with relative risk and odds ratio for 2×2 tables.",
    tables: ['contingency'],
    minSets: 2,
  },
  {
    type: 'fraction',
    name: 'Fraction of total',
    group: 'Parts of whole analyses',
    blurb: 'Each value as a fraction and percent of its column total.',
    tables: ['parts'],
    minSets: 1,
  },
  {
    type: 'nested',
    name: 'Nested t test and one-way ANOVA',
    group: 'Nested analyses',
    blurb: 'Compares groups while treating each subcolumn (subject) as the experimental unit, using a mixed model. Two groups: nested t test. More: nested one-way ANOVA.',
    tables: ['nested'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'descriptive',
    name: 'Descriptive statistics',
    group: 'Multiple variable analyses',
    blurb: 'Mean, SD, SEM, median, quartiles and the 95% confidence interval of each variable.',
    tables: ['multi'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'descriptive',
    name: 'Descriptive statistics',
    group: 'Nested analyses',
    blurb: 'Mean, SD, SEM, median and quartiles of all values in each group.',
    tables: ['nested'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'correlation',
    name: 'Correlation matrix',
    group: 'Multiple variable analyses',
    blurb: 'Pearson or Spearman correlation between every pair of variables, matched by row.',
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'normality',
    name: 'Normality and lognormality tests',
    group: 'Multiple variable analyses',
    blurb: "D'Agostino-Pearson, Anderson-Darling, Shapiro-Wilk and Kolmogorov-Smirnov tests for each variable.",
    tables: ['multi'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'transform',
    name: 'Transform',
    group: 'Data processing',
    blurb: 'Make a new data table with every Y value transformed (log, square root, reciprocal and more), and X too on XY tables.',
    tables: ['xy', 'column', 'grouped'],
    minSets: 1,
    rawOnly: true,
    makesTable: true,
  },
  {
    type: 'normalize',
    name: 'Normalize',
    group: 'Data processing',
    blurb: 'Make a new data table with each data set rescaled so its baseline is 0% and its top is 100%.',
    tables: ['xy', 'column', 'grouped'],
    minSets: 1,
    rawOnly: true,
    makesTable: true,
  },
];

/** Listed so users can see what is coming; not yet selectable. */
export const PLANNED: { group: string; names: string[] }[] = [];

/** The definition for an analysis type; when a type works on several table kinds, the one for this kind. */
export function analysisDef(type: AnalysisType, kind?: TableKind): AnalysisDef {
  return ANALYSES.find((a) => a.type === type && (!kind || a.tables.includes(kind))) ?? ANALYSES.find((a) => a.type === type)!;
}

export function draws(type: AnalysisType): AnalysisDef['draws'] {
  return ANALYSES.find((a) => a.type === type)?.draws;
}
