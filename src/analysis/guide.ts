/**
 * "Help me choose": the questions scientists ask of each kind of table, in plain words, each
 * pointing at the analysis that answers it, with the one thing to check before trusting it.
 */
import type { AnalysisType, DataTable } from '../model/types';
import { msg } from '../i18n';

export interface Goal {
  question: string;
  type: AnalysisType;
  /** What to check or choose next, shown with the analysis. */
  tip: string;
}

export function goalsFor(table: DataTable, available: AnalysisType[]): Goal[] {
  const n = table.datasets.length;
  const all: Goal[] = [];
  const add = (type: AnalysisType, question: string, tip: string) => all.push({ type, question, tip });
  switch (table.kind) {
    case 'column':
      if (n === 2) add('ttest', msg('Are the two groups different?'), msg('Choose Paired if each row is the same subject measured twice. If the SDs look very different, choose Welch.'));
      else add('anova1', msg('Do the groups differ from each other?'), msg('Choose Repeated measures if each row is one subject measured in every group. Pick Dunnett to compare each group with a control only.'));
      add('nonparam', msg('Compare groups without assuming a normal distribution'), msg('Use this for ranks, scores, or small samples that are clearly skewed. It compares medians rather than means.'));
      add('onesample', msg('Is the average different from a set value?'), msg('Type the value to compare against, such as 100 for percent of control or 0 for change.'));
      add('descriptive', msg('Summarize each group: mean, SD, median, range'), msg('Nothing to decide. Every summary is listed for each data set.'));
      add('normality', msg('Do the values follow a normal distribution?'), msg('With fewer than about 8 values these tests can miss a problem, so look at the graph too.'));
      add('outliers', msg('Is one value an outlier?'), msg('Grubbs finds one outlier at a time and assumes the rest are normal. Never drop a value only because a test flags it.'));
      add('frequency', msg('How many values fall in each range?'), msg('Choose the bin width, or leave it automatic. Graph it as a histogram.'));
      if (n === 2) add('blandaltman', msg('Do two methods measure the same thing?'), msg('Each row must be one sample measured by both methods.'));
      if (n >= 2) add('roc', msg('How well does a measurement tell two groups apart?'), msg('Choose which data set is the patients (or positives) and which the controls.'));
      break;
    case 'xy':
      add('linreg', msg('Is there a straight-line relationship? What is the slope?'), msg('Look at the residuals: a curve in them means a straight line is the wrong model.'));
      add('nonlin', msg('Fit a curve: dose-response, growth, decay or binding'), msg('Pick the equation that matches the biology. A good fit needs data on both plateaus for sigmoid curves.'));
      add('correlation', msg('Do X and Y rise and fall together?'), msg('Choose Spearman if the relationship is curved or the data are ranks.'));
      add('interpolate', msg('Read unknown samples off a standard curve'), msg('Enter the unknowns as Y values with no X, then pick the curve the standards follow.'));
      add('auc', msg('What is the area under the curve?'), msg('Set the baseline. Peaks below it count as negative area unless you leave them out.'));
      break;
    case 'grouped':
      add('anova2', msg('Do two factors affect the outcome, and do they interact?'), msg('The interaction answers whether the effect of one factor depends on the other. Read it first.'));
      add('multit', msg('Compare two groups at every row'), msg('Each row gets its own test, with a correction for testing many rows.'));
      break;
    case 'contingency':
      add('contingency', msg('Is the outcome related to the group?'), msg("Fisher's exact test is right for 2×2 tables with small counts. Chi-square suits larger tables."));
      break;
    case 'survival':
      add('survival', msg('Do the groups survive differently?'), msg('The log-rank test compares the whole curves. The hazard ratio says how much faster one group has events.'));
      break;
    case 'parts':
      add('fraction', msg("What is each part's share of the whole?"), msg('Results list each fraction with a confidence interval.'));
      break;
    case 'multi':
      add('correlation', msg('Which variables go up and down together?'), msg('Choose Spearman for ranks or curved relationships.'));
      break;
    case 'nested':
      add('nested', msg('Do the groups differ, with replicates nested in subjects?'), msg('This treats each subject, not each replicate, as the unit, so P values are not inflated.'));
      break;
  }
  return all.filter((g) => available.includes(g.type));
}
