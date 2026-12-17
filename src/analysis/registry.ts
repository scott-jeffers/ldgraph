import type { AnalysisType, TableKind } from '../model/types';

/**
 * Marks English text for the interface dictionaries (src/i18n). This module runs in the analysis
 * worker, which must not load the i18n store, so it uses its own identity marker; the dialog
 * translates the text with t() where it shows.
 */
const msg = <T extends string>(en: T): T => en;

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
    name: msg('Descriptive statistics'),
    group: msg('Column analyses'),
    blurb: msg('Mean, SD, SEM, median, quartiles and the 95% confidence interval of each data set.'),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'ttest',
    name: msg('t test'),
    group: msg('Column analyses'),
    blurb: msg('Compare the means of two data sets: unpaired, Welch (unequal SDs) or paired.'),
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'equivalence',
    name: msg('Equivalence test (TOST)'),
    group: msg('Column analyses'),
    blurb: msg('Show that two means are the same within bounds you choose, such as a new batch against a reference: two one-sided t tests and the 90% CI of the difference.'),
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'anova1',
    name: msg('One-way ANOVA'),
    group: msg('Column analyses'),
    blurb: msg('Compare three or more means: ordinary, Welch and Brown-Forsythe (unequal SDs) or repeated measures, with Tukey, Dunnett, Games-Howell, Dunnett T3, Bonferroni, Šídák, Holm-Šídák or Fisher LSD comparisons.'),
    tables: ['column'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'onesample',
    name: msg('One sample t and Wilcoxon test'),
    group: msg('Column analyses'),
    blurb: msg('Compare the mean (t test) or median (Wilcoxon signed-rank test) of each data set with a hypothetical value, such as 100%.'),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'nonparam',
    name: msg('Mann-Whitney and Kruskal-Wallis'),
    group: msg('Column analyses'),
    blurb: msg('Rank-based comparisons that do not assume a Gaussian distribution. Two groups: Mann-Whitney or Wilcoxon. More: Kruskal-Wallis or Friedman, with Dunn.'),
    tables: ['column'],
    minSets: 2,
    rawOnly: true,
    draws: 'comparisons',
  },
  {
    type: 'distfit',
    name: msg('Fit a distribution and tolerance interval'),
    group: msg('Column analyses'),
    blurb: msg('Fit normal, lognormal, gamma, Weibull and exponential distributions and rank them by AICc. Also the normal tolerance interval: the range that holds, say, 95% of the population with 95% confidence.'),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'frequency',
    name: msg('Frequency distribution'),
    group: msg('Column analyses'),
    blurb: msg('Count how many values fall in each bin, as counts, percents or fractions, optionally cumulative. Graph it as a histogram.'),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'outliers',
    name: msg('Identify outliers'),
    group: msg('Column analyses'),
    blurb: msg('Grubbs test for the most extreme value, repeated until none is left, with a cleaned copy of the data.'),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'roc',
    name: msg('ROC curve'),
    group: msg('Column analyses'),
    blurb: msg('How well a measurement separates patients from controls: area under the curve, sensitivity and specificity at every cutoff.'),
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'blandaltman',
    name: msg('Bland-Altman method comparison'),
    group: msg('Column analyses'),
    blurb: msg('Do two methods agree? Bias and 95% limits of agreement from the differences between paired measurements.'),
    tables: ['column'],
    minSets: 2,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'gof',
    name: msg('Chi-square goodness of fit'),
    group: msg('Column analyses'),
    blurb: msg('Do observed counts (one category per row) match an expected distribution? Pick the observed counts, then optionally a data set of expected counts or percents.'),
    tables: ['column'],
    minSets: 1,
    maxSets: 2,
    rawOnly: true,
  },
  {
    type: 'padjust',
    name: msg('Correct a list of P values'),
    group: msg('Column analyses'),
    blurb: msg('Enter P values from separate tests, one per row, and get Bonferroni, Holm, Šídák and false discovery rate (FDR) adjusted values side by side.'),
    tables: ['column'],
    minSets: 1,
    maxSets: 1,
    rawOnly: true,
  },
  {
    type: 'normality',
    name: msg('Normality and lognormality tests'),
    group: msg('Column analyses'),
    blurb: msg("D'Agostino-Pearson, Anderson-Darling, Shapiro-Wilk and Kolmogorov-Smirnov tests of whether each data set looks Gaussian."),
    tables: ['column'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'correlation',
    name: msg('Correlation'),
    group: msg('Column analyses'),
    blurb: msg('Pearson or Spearman correlation between every pair of columns, matched by row.'),
    tables: ['column'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'linreg',
    name: msg('Simple linear regression'),
    group: msg('XY analyses'),
    blurb: msg('Fit a straight line to each data set. Every replicate is treated as its own point.'),
    tables: ['xy'],
    minSets: 1,
    draws: 'curve',
  },
  {
    type: 'deming',
    name: msg('Deming regression'),
    group: msg('XY analyses'),
    blurb: msg('A straight line when X is measured with error too, as when comparing two methods: slope and intercept with jackknife CIs.'),
    tables: ['xy'],
    minSets: 1,
    rawOnly: true,
    draws: 'curve',
  },
  {
    type: 'nonlin',
    name: msg('Nonlinear regression (curve fit)'),
    group: msg('XY analyses'),
    blurb: msg('Fit dose-response, exponential, enzyme kinetics and other curves by least squares.'),
    tables: ['xy'],
    minSets: 1,
    draws: 'curve',
  },
  {
    type: 'interpolate',
    name: msg('Interpolate a standard curve'),
    group: msg('XY analyses'),
    blurb: msg('Fit a curve to the standards, then read X for unknowns: Y values entered on rows with an empty X.'),
    tables: ['xy'],
    minSets: 1,
    maxSets: 1,
    draws: 'curve',
  },
  {
    type: 'correlation',
    name: msg('Correlation'),
    group: msg('XY analyses'),
    blurb: msg('Pearson or Spearman correlation between X and each Y data set. Every replicate counts as a point.'),
    tables: ['xy'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'auc',
    name: msg('Area under curve'),
    group: msg('XY analyses'),
    blurb: msg('Total area and peaks above a baseline, by the trapezoid rule on the mean of each X, with a standard error from the replicates.'),
    tables: ['xy'],
    minSets: 1,
  },
  {
    type: 'rowstats',
    name: msg('Row statistics'),
    group: msg('Grouped analyses'),
    blurb: msg("Mean, SD, SEM and n of every row: of each data set's replicates, or across all chosen data sets."),
    tables: ['grouped'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'rowstats',
    name: msg('Row statistics'),
    group: msg('XY analyses'),
    blurb: msg("Mean, SD, SEM and n at every X: of each data set's replicates, or across all chosen data sets."),
    tables: ['xy'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'anova2',
    name: msg('Two-way ANOVA'),
    group: msg('Grouped analyses'),
    blurb: msg('Tests the row factor, the column factor and their interaction, ordinary or repeated measures, then compares cell or main-effect means with Tukey, Dunnett, Bonferroni, Šídák, Holm-Šídák or Fisher LSD.'),
    tables: ['grouped'],
    minSets: 2,
  },
  {
    type: 'anova3',
    name: msg('Three-way ANOVA'),
    group: msg('Grouped analyses'),
    blurb: msg('Three factors: rows, columns, and two or more blocks of columns (for example the first half and second half). Type III sums of squares.'),
    tables: ['grouped'],
    minSets: 4,
    rawOnly: true,
  },
  {
    type: 'multit',
    name: msg('Multiple t or Mann-Whitney tests'),
    group: msg('Grouped analyses'),
    blurb: msg('One t test or Mann-Whitney test per row comparing two columns, corrected for multiple comparisons.'),
    tables: ['grouped'],
    minSets: 2,
    maxSets: 2,
  },
  {
    type: 'survival',
    name: msg('Kaplan-Meier with log-rank'),
    group: msg('Survival analyses'),
    blurb: msg('Survival curves, median survival, the log-rank and Gehan-Breslow-Wilcoxon tests, and the hazard ratio.'),
    tables: ['survival'],
    minSets: 1,
  },
  {
    type: 'contingency',
    name: msg("Chi-square and Fisher's exact test"),
    group: msg('Contingency analyses'),
    blurb: msg("Does the outcome depend on the group? Fisher's exact test or chi-square, with relative risk and odds ratio for 2×2 tables."),
    tables: ['contingency'],
    minSets: 2,
  },
  {
    type: 'kappa',
    name: msg("Agreement between two raters (Cohen's kappa)"),
    group: msg('Contingency analyses'),
    blurb: msg('How well two raters or methods agree beyond chance. Rows are rater 1, columns rater 2, with the same categories in the same order. Weighted kappa for ordered categories.'),
    tables: ['contingency'],
    minSets: 2,
  },
  {
    type: 'cmh',
    name: msg('Stratified 2×2 tables (Cochran-Mantel-Haenszel)'),
    group: msg('Contingency analyses'),
    blurb: msg('One 2×2 table per stratum (site, batch, sex), as pairs of rows: the common odds ratio, the Cochran-Mantel-Haenszel test and the Breslow-Day test of equal odds ratios.'),
    tables: ['contingency'],
    minSets: 2,
    maxSets: 2,
  },
  {
    type: 'fraction',
    name: msg('Fraction of total'),
    group: msg('Parts of whole analyses'),
    blurb: msg('Each value as a fraction and percent of its column total.'),
    tables: ['parts'],
    minSets: 1,
  },
  {
    type: 'nested',
    name: msg('Nested t test and one-way ANOVA'),
    group: msg('Nested analyses'),
    blurb: msg('Compares groups while treating each subcolumn (subject) as the experimental unit, using a mixed model. Two groups: nested t test. More: nested one-way ANOVA.'),
    tables: ['nested'],
    minSets: 2,
    draws: 'comparisons',
  },
  {
    type: 'multireg',
    name: msg('Multiple linear regression'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Predict one variable from several others: coefficients with CIs and P values, R squared, VIF for collinearity.'),
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'cox',
    name: msg('Cox proportional hazards regression'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Survival with several predictors: one column of times, one of events (1) or censored (0), then the predictors. Hazard ratios with CIs.'),
    tables: ['multi'],
    minSets: 3,
    rawOnly: true,
  },
  {
    type: 'pca',
    name: msg('Principal component analysis (PCA)'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Reduce many correlated variables to a few components: eigenvalues, variance explained, loadings and scores.'),
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'logistic',
    name: msg('Simple and multiple logistic regression'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Predict a yes/no outcome (coded 1 or 0) from one or more variables: odds ratios with CIs, likelihood ratio test, pseudo R squared.'),
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'poisson',
    name: msg('Poisson regression (counts)'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Predict a count, such as colonies, cells or events, from one or more variables: rate ratios with CIs, an optional exposure, and negative binomial for counts that vary more than Poisson allows.'),
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'descriptive',
    name: msg('Descriptive statistics'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Mean, SD, SEM, median, quartiles and the 95% confidence interval of each variable.'),
    tables: ['multi'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'descriptive',
    name: msg('Descriptive statistics'),
    group: msg('Nested analyses'),
    blurb: msg('Mean, SD, SEM, median and quartiles of all values in each group.'),
    tables: ['nested'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'correlation',
    name: msg('Correlation matrix'),
    group: msg('Multiple variable analyses'),
    blurb: msg('Pearson or Spearman correlation between every pair of variables, matched by row.'),
    tables: ['multi'],
    minSets: 2,
    rawOnly: true,
  },
  {
    type: 'normality',
    name: msg('Normality and lognormality tests'),
    group: msg('Multiple variable analyses'),
    blurb: msg("D'Agostino-Pearson, Anderson-Darling, Shapiro-Wilk and Kolmogorov-Smirnov tests for each variable."),
    tables: ['multi'],
    minSets: 1,
    rawOnly: true,
  },
  {
    type: 'transform',
    name: msg('Transform'),
    group: msg('Data processing'),
    blurb: msg('Make a new data table with every Y value transformed (log, square root, reciprocal and more), and X too on XY tables.'),
    tables: ['xy', 'column', 'grouped'],
    minSets: 1,
    rawOnly: true,
    makesTable: true,
  },
  {
    type: 'normalize',
    name: msg('Normalize'),
    group: msg('Data processing'),
    blurb: msg('Make a new data table with each data set rescaled so its baseline is 0% and its top is 100%.'),
    tables: ['xy', 'column', 'grouped'],
    minSets: 1,
    rawOnly: true,
    makesTable: true,
  },
];

/**
 * Listed so people can discover that these methods exist and what they are for; shown
 * greyed out and not selectable.
 */
export const PLANNED: { group: string; items: { name: string; what: string }[] }[] = [
  {
    group: msg('Machine learning (not built yet)'),
    items: [
      { name: msg('Decision tree'), what: msg('Splits the data into yes/no rules that predict an outcome, such as "pH below 6 and temperature above 30: the batch fails".') },
      { name: msg('Random forest and boosted trees'), what: msg('Many decision trees voting together: usually more accurate than one tree, but harder to read.') },
      { name: msg('Neural network'), what: msg('Layers of simple units that learn curved, tangled relationships from many examples.') },
      { name: msg('k-nearest neighbors'), what: msg('Predicts a sample from the most similar samples already known.') },
      { name: msg('Support vector machine'), what: msg('Finds the widest gap that separates two groups of samples.') },
      { name: msg('Naive Bayes'), what: msg('Classifies samples from the probability of each feature in each group, treating features as independent.') },
    ],
  },
  {
    group: msg('Text analysis (not built yet)'),
    items: [
      { name: msg('Word and phrase counts'), what: msg('Counts how often words and phrases appear, such as in lab notes or deviation reports.') },
      { name: msg('Topic modeling'), what: msg('Finds groups of words that tend to appear together, the themes running through many documents.') },
      { name: msg('Sentiment scoring'), what: msg('Scores how positive or negative each piece of text is, such as free-text survey answers.') },
    ],
  },
];

/** The definition for an analysis type; when a type works on several table kinds, the one for this kind. */
export function analysisDef(type: AnalysisType, kind?: TableKind): AnalysisDef {
  return ANALYSES.find((a) => a.type === type && (!kind || a.tables.includes(kind))) ?? ANALYSES.find((a) => a.type === type)!;
}

export function draws(type: AnalysisType): AnalysisDef['draws'] {
  return ANALYSES.find((a) => a.type === type)?.draws;
}
