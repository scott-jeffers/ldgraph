/**
 * "Help me choose": the questions scientists ask of each kind of table, in plain words, each
 * pointing at the analysis that answers it, with the one thing to check before trusting it.
 */
import type { AnalysisType, DataTable } from '../model/types';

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
      if (n === 2) add('ttest', 'Are the two groups different?', 'Choose Paired if each row is the same subject measured twice. If the SDs look very different, choose Welch.');
      else add('anova1', 'Do the groups differ from each other?', 'Choose Repeated measures if each row is one subject measured in every group. Pick Dunnett to compare each group with a control only.');
      add('nonparam', 'Compare groups without assuming a normal distribution', 'Use this for ranks, scores, or small samples that are clearly skewed. It compares medians rather than means.');
      add('onesample', 'Is the average different from a set value?', 'Type the value to compare against, such as 100 for percent of control or 0 for change.');
      add('descriptive', 'Summarize each group: mean, SD, median, range', 'Nothing to decide. Every summary is listed for each data set.');
      add('normality', 'Do the values follow a normal distribution?', 'With fewer than about 8 values these tests can miss a problem, so look at the graph too.');
      add('outliers', 'Is one value an outlier?', 'Grubbs finds one outlier at a time and assumes the rest are normal. Never drop a value only because a test flags it.');
      add('frequency', 'How many values fall in each range?', 'Choose the bin width, or leave it automatic. Graph it as a histogram.');
      if (n === 2) add('blandaltman', 'Do two methods measure the same thing?', 'Each row must be one sample measured by both methods.');
      if (n >= 2) add('roc', 'How well does a measurement tell two groups apart?', 'Choose which data set is the patients (or positives) and which the controls.');
      break;
    case 'xy':
      add('linreg', 'Is there a straight-line relationship? What is the slope?', 'Look at the residuals: a curve in them means a straight line is the wrong model.');
      add('nonlin', 'Fit a curve: dose-response, growth, decay or binding', 'Pick the equation that matches the biology. A good fit needs data on both plateaus for sigmoid curves.');
      add('correlation', 'Do X and Y rise and fall together?', 'Choose Spearman if the relationship is curved or the data are ranks.');
      add('interpolate', 'Read unknown samples off a standard curve', 'Enter the unknowns as Y values with no X, then pick the curve the standards follow.');
      add('auc', 'What is the area under the curve?', 'Set the baseline. Peaks below it count as negative area unless you leave them out.');
      break;
    case 'grouped':
      add('anova2', 'Do two factors affect the outcome, and do they interact?', 'The interaction answers whether the effect of one factor depends on the other. Read it first.');
      add('multit', 'Compare two groups at every row', 'Each row gets its own test, with a correction for testing many rows.');
      break;
    case 'contingency':
      add('contingency', 'Is the outcome related to the group?', "Fisher's exact test is right for 2×2 tables with small counts. Chi-square suits larger tables.");
      break;
    case 'survival':
      add('survival', 'Do the groups survive differently?', 'The log-rank test compares the whole curves. The hazard ratio says how much faster one group has events.');
      break;
    case 'parts':
      add('fraction', "What is each part's share of the whole?", 'Results list each fraction with a confidence interval.');
      break;
    case 'multi':
      add('correlation', 'Which variables go up and down together?', 'Choose Spearman for ranks or curved relationships.');
      break;
    case 'nested':
      add('nested', 'Do the groups differ, with replicates nested in subjects?', 'This treats each subject, not each replicate, as the unit, so P values are not inflated.');
      break;
  }
  return all.filter((g) => available.includes(g.type));
}
