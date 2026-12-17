/**
 * The guide the API gives a caller before it builds a project: table types, the analyses
 * and graph types that fit each, and their settings. Built from the app's own registries,
 * so it never drifts from what the app offers.
 */
import { typeStates } from '../graph/graphTypes';
import { newTable } from '../model/factory';
import { KINDS } from '../model/kinds';
import { SUMMARY_KINDS, Y_FORMATS } from '../model/summary';
import type { TableKind } from '../model/types';
import { analysesFor } from './build';
import { LIMITS } from './spec';

const KIND_ORDER: TableKind[] = ['column', 'xy', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested'];

const LAYOUT: Record<TableKind, string> = {
  column: 'Each data set is one group (column); values is a flat list, and groups may have different lengths. Paired data: row i of every column is the same subject.',
  xy: 'x holds one X value per row; each data set is one Y series. A row of values may be a list of replicates, e.g. [[1.2, 1.4, 1.1], [2.0, 2.3, 2.2]].',
  grouped: 'row_titles name the rows (one factor); each data set is a column (the other factor). Each row of values is a list of replicates, e.g. [[5, 6, 7], [8, 9, 7]].',
  contingency: 'row_titles name the groups (e.g. treatments); each data set is an outcome (e.g. "Died", "Survived"); values are counts, one per row.',
  survival: 'Each data set is a group with times (time to event or last follow-up) and events (1 = event happened, 0 = censored). x_title names the time unit, e.g. "Days".',
  parts: 'row_titles name the parts; each data set is one whole, values one per part.',
  multi: 'Each data set is a variable (column) and each row is one subject or sample; values are flat lists of the same length. A data set may hold text labels (such as "North", "South") to make a category column, used as a factor by the general linear model.',
  nested: 'Each data set is a group; each row of values lists one value per subcolumn (subject or replicate unit), e.g. [[3.1, 2.9], [3.4, 3.0]].',
};

/** Options worth knowing, by analysis type. Defaults are the ones bench scientists expect. */
const OPTIONS: Partial<Record<string, string>> = {
  ttest: 'tKind: "unpaired" (default, pooled SD), "welch" or "paired".',
  anova1: 'postHoc: "tukey" (default, Tukey-Kramer), "dunnett", "bonferroni", "sidak", "holm-sidak", "lsd" (Fisher LSD), "games-howell", "dunnett-t3"; family: "all" or "control" (with control: data set index); paired: true for repeated measures; unequalVar: true for Welch and Brown-Forsythe.',
  nonparam: 'paired: true for Wilcoxon (2 sets) or Friedman (3+); otherwise Mann-Whitney (2) or Kruskal-Wallis (3+) with Dunn comparisons.',
  onesample: 'mu: the hypothetical value (default 0); oneTest: "t" (default), "wilcoxon" or "both".',
  correlation: 'corrKind: "pearson" (default), "spearman" or "kendall".',
  nonlin: 'model: "agonist4" (default, log(agonist) vs response, variable slope), "inhibitor4", "agonist3", "inhibitor3", "mm" (Michaelis-Menten), "decay1", "assoc1", "growth", "gauss", "poly2", "poly3", "fivePL", "decay2", "assoc2", "boltzmann", "hill", "totalbind", "power", "line", or "custom" with customEq such as "Y = A*exp(-K*X) + C" and customInit; logX: true when X is entered as concentrations and the model takes log(X); fitMethod: "ls" (default), "robust", "rout"; compareFit: "oneCurve" or a parameter name to compare data sets.',
  interpolate: 'model: as for nonlin (default "agonist4"); the unknowns are rows with Y and no X.',
  linreg: 'None needed. A graph of the same table draws the fitted line.',
  auc: 'baseline: Y value of the baseline (default 0).',
  anova2: 'rm2: "none" (default), "rows", "cols" or "both" for repeated measures; family2: "withinRows" (default), "withinCols", "mainCols", "mainRows", "allCells"; vsControl: true to compare with the first.',
  multit: 'tKind: "unpaired" (default) or "welch"; multiNonparam: true for Mann-Whitney tests; correction: "holm-sidak" (default) or "fdr".',
  contingency: 'contTest: "fisher" (default for 2x2), "chisq" or "mcnemar"; diagnostic: true for sensitivity and specificity.',
  survival: 'survTimes: comma-separated times at which to report the survival fraction, e.g. "12, 24".',
  frequency: 'binWidth, binStart; freqAs: "count" (default), "percent" or "fraction"; cumulative: true.',
  outliers: 'outlierAlpha (default 0.05); outlierIterate: true to keep removing.',
  multireg: 'yVar: the title of the outcome variable\'s data set (the others are predictors).',
  logistic: 'yVar: the title of the 0/1 outcome variable\'s data set.',
  doe: 'Fits a designed experiment. Put each factor (settings) and each response (results) in its own data set, one row per run. doeFactors: titles of the factor data sets (default: data sets with five or fewer distinct values; data sets titled "Run order" or "Standard order" are skipped); the others are responses. doeModel: "auto" (default: full quadratic when every factor has 3+ levels, else main effects and two-factor interactions), "linear", "interactions" or "quadratic". Coefficients are in coded units (−1 low, +1 high). Results give effects with lack of fit, coefficients and the stationary point; the app adds an interactive profiler.',
  cluster: 'Groups rows across the chosen variables. clusterMethod: "hierarchical" (default) or "kmeans"; linkage: "ward" (default), "average", "complete" or "single"; clusterK: number of clusters (default: the k from 2 to 10 with the best mean silhouette width); clusterStandardize: false to use original units (default true, z-scores). A cellplot graph with multi.cluster true draws the clustered heatmap with dendrograms.',
  spc: 'Control chart (column table): each data set is one process variable, values in the order measured. spcSubgroup: values per subgroup (default 1 = individuals and moving range; 2-9 gives mean and range, 10-25 mean and SD); spcChart: "auto", "imr", "xbarr" or "xbars"; spcRules: "we" (default, Western Electric 1, 5, 6 and 8 on one side), "nelson" (all eight) or "limits". specLSL, specUSL, specTarget: give one or both limits for Cp, Cpk, Pp, Ppk (95% CIs, Bissell for Cpk) and expected ppm out of spec. The app draws the chart; results list limits and every flagged point.',
  stability: 'Stability and shelf life (xy table): X is storage time, each data set one batch (replicates allowed). stabLower and/or stabUpper: the acceptance limits (at least one is required). Follows ICH Q1E: tests equal slopes, then equal intercepts, at the 0.25 level to choose separate lines, a common slope or one pooled line; the shelf life is the earliest time the one-sided 95% confidence bound of the mean meets the limit (97.5% each side with two limits), the shortest across batches. Results give the poolability ANOVA, each line and each batch\'s estimate; the app draws the shelf-life chart.',
  gaugerr: 'Crossed gauge R&R (multi table, one row per measurement): grrPart and grrOperator: titles of the part and operator data sets (text values are fine), yVar: the measurement; grrTolerance: optional USL − LSL for % of tolerance. ANOVA method (AIAG), interaction pooled when P > 0.25; gives variance components, % contribution, % study variation and the number of distinct categories. Needs a balanced study with at least two measurements per part and operator.',
  glm: 'yVar: the title of the outcome\'s data set; glmFactors: titles of the data sets to treat as factors (default: the text columns; the other chosen data sets are covariates); glmInteractions: "factors" (default, two-way between factors), "none" or "all" (also each factor with each covariate, to test equal slopes). Type III tests, LS means at the covariate means, Tukey-Kramer comparisons.',
  poisson: 'yVar: the title of the count outcome\'s data set; exposureVar: optional title of the exposure (time, area or volume each count covers, so rate ratios are per unit); countModel: "poisson" (default), "quasi" (SEs scaled by Pearson dispersion) or "negbin" (negative binomial, NB2). The other data sets are predictors.',
  cox: 'timeVar and eventVar: titles of the time and the 1/0 event variables; the rest are covariates.',
  deming: 'demingRatio: ratio of Y to X error variances (default 1).',
  normality: 'logValues: true to test lognormality.',
  equivalence: 'eqLow and eqHigh: the equivalence bounds on the difference (second data set minus first), e.g. -0.5 and 0.5; tKind: "unpaired" (default), "welch" or "paired".',
  distfit: 'tolCoverage: share of the population the normal tolerance interval covers (default 0.95), at 95% confidence.',
  kappa: 'kappaWeights: "none" (default), "linear" or "quadratic" for ordered categories. Rows are rater 1, data sets (columns) rater 2, same categories in the same order.',
  cmh: 'Two data sets (the outcomes); each pair of rows is one stratum (rows 1-2, 3-4, ...). yates: true for a continuity correction.',
};

/** Reading data off a picture of a graph, for a caller that can see images. */
const PICTURES = [
  '## Data from a picture of a graph',
  'When someone gives you only a picture of a graph (a figure from a paper, a slide, a screenshot) and wants the numbers, a table, a new analysis or a redrawn graph:',
  '1. Read the axes first: the axis titles and units, the lowest and highest labelled ticks on each axis, and whether an axis is logarithmic (ticks such as 1, 10, 100 evenly spaced). Note any axis break.',
  '2. Pick the table type from what the graph shows: points or curves against a numeric X give an xy table (one data set per series, one row per X); bars or dot plots of groups give a column table, or grouped when bars are clustered. Bars with error bars are summaries: use entry "sdn" or "semn" when the legend says what the bars show and n is known, else "sd" or "sem".',
  '3. Estimate each value by its position between the nearest labelled ticks (on a log axis, interpolate the logarithms). Read every point, not a smoothed curve. Keep about three significant figures; more is false precision.',
  '4. Call create_project with the table and a graph of the same type, with the same axis ranges (yMin, yMax, xMin, xMax, yLog, xLog) and titles as the original.',
  '5. Redraw check: compare the returned picture with the original, point by point. If any point is off by more than about 1% of the axis range, correct it and call create_project again. Report the largest difference you still see.',
  '6. Tell the person the values were read from a picture, give the link, and say they can check or refine every point in LDGraph with File, Read data from a graph picture, which reads clicked points exactly from the pixels.',
  'Never present read-off values as the original data, and never invent points hidden behind others or outside the plot.',
].join('\n');

export function guideText(topic: 'all' | 'tables' | 'analyses' | 'graphs' | 'pictures' = 'all'): string {
  if (topic === 'pictures') return PICTURES;
  const out: string[] = [];
  if (topic === 'all') {
    out.push(
      '# LDGraph project guide',
      'A project is tables of data, analyses of those tables, and graphs. Send it to create_project as JSON; the answer has the results, pictures of the graphs and a link that opens the whole project in LDGraph (ldgraph.com/app), where every result stays linked to its data.',
      'All P values are two-tailed and confidence intervals are 95%. Tables, analyses and graphs refer to each other by name (or by position, counting from 0).',
      `Limits per request: ${LIMITS.tables} tables, ${LIMITS.analyses} analyses, ${LIMITS.graphs} graphs, ${LIMITS.values.toLocaleString('en-US')} values.`,
      '',
    );
  }
  if (topic === 'all' || topic === 'tables') {
    out.push('## Table types (pick the table type first)');
    for (const k of KIND_ORDER) out.push(`- **${k}** (${KINDS[k].name}): ${LAYOUT[k]}`);
    out.push(
      '',
      `Summary entry (${SUMMARY_KINDS.join(', ')} tables): set entry to one of ${Object.entries(Y_FORMATS)
        .map(([id, f]) => `"${id}" (${f.subs.join(', ')})`)
        .join(', ')}; each row of values is then that list, e.g. entry "sdn" and values [[12.1, 2.3, 6], [15.0, 2.8, 6]].`,
      'Blank cells are null.',
      '',
    );
  }
  if (topic === 'all' || topic === 'analyses') {
    out.push('## Analyses by table type (type: name; options)');
    for (const k of KIND_ORDER) {
      out.push(`### ${k}`);
      for (const a of analysesFor({ kind: k })) {
        const sets = a.maxSets === a.minSets ? `exactly ${a.minSets}` : a.maxSets ? `${a.minSets} to ${a.maxSets}` : `${a.minSets} or more`;
        out.push(`- **${a.type}**: ${a.name} (${sets} data sets). ${a.blurb}${OPTIONS[a.type] ? ` Options: ${OPTIONS[a.type]}` : ''}`);
      }
    }
    out.push(
      '### Not in the app: the advanced_analysis tool',
      'Discriminant analysis, factor analysis, PLS regression, time series, reliability growth, decision trees and conjoint analysis run through the separate advanced_analysis tool, which takes named columns rather than a table and returns results only (no graphs or link).',
      '',
    );
  }
  if (topic === 'all' || topic === 'graphs') {
    out.push(
      '## Graph types by table type',
      'Set a graph\'s type to one of these ids. "fits" types draw the table as it is; "after a step" types read the table another way first (the table itself is not changed).',
    );
    for (const k of KIND_ORDER) {
      const states = typeStates(newTable(k, 'Data', { rows: 3 }));
      const fits = states.filter((s) => s.state === 'fit').map((s) => s.id);
      const steps = states.filter((s) => s.state === 'step').map((s) => s.id);
      out.push(`- **${k}**: fits ${fits.join(', ')}${steps.length ? `; after a step ${steps.join(', ')}` : ''}`);
    }
    out.push(
      '',
      'Graph fields: title, x_title, y_title, error_bars ("sd", "sem", "ci95", "none"), analysis (which analysis draws significance brackets or a fitted curve; the first one of the table that can is used unless false).',
      'More settings go in options: yFromZero, yMin, yMax, yStep, yLog, xLog, xMin, xMax, palette ("stain", "mono", "contrast"), showPoints, showNs, legend, legendPos ("right", "top"), pLabel ("stars", "p"), fitBand, fitEquation, atRisk, widthMm, heightMm, fontPt, markerScale, numFormat ("auto", "thousands", "sci").',
    );
  }
  if (topic === 'all') out.push('', 'Reading data from a picture of a graph: call ldgraph_guide with topic "pictures".');
  return out.join('\n');
}
