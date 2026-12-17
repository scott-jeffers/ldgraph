/**
 * The built-in help: short pages in our own words about every analysis, the table types,
 * graphs and the statistical ideas behind them. Ships with the app, so it works offline.
 * Methods are cited to the published papers and books they come from.
 */
import type { AnalysisType } from '../model/types';

export type HelpGroup = 'Start here' | 'Data tables' | 'Analyses' | 'Graphs and layouts' | 'Ideas';

export interface HelpTopic {
  id: string;
  title: string;
  group: HelpGroup;
  /** One or two sentences: what it is for. */
  summary: string;
  /** Longer explanation, one paragraph per entry. */
  body?: string[];
  /** What to check before trusting the result. Shown as a checklist on results. */
  checks?: string[];
  /** The defaults LDGraph uses, stated plainly. */
  defaults?: string;
  /** Published sources for the method. */
  cite?: string[];
  /** Other topic ids worth reading next. */
  related?: string[];
  /** Words people may search for that aren't in the title. */
  keywords?: string;
  /** For analyses: the analysis type this page describes. */
  analysis?: AnalysisType;
}

const A = (analysis: AnalysisType, t: Omit<HelpTopic, 'id' | 'group' | 'analysis'>): HelpTopic => ({ id: `analysis-${analysis}`, group: 'Analyses', analysis, ...t });

export const TOPICS: HelpTopic[] = [
  // ------------------------------------------------------------------ Start here
  {
    id: 'start',
    title: 'How LDGraph is organized',
    group: 'Start here',
    summary: 'A project holds data tables. Each table can have analyses and graphs, which update by themselves when you change the data.',
    body: [
      'Start by choosing the kind of table that matches how your data is arranged. The table type decides which analyses and graphs are offered, so this first choice matters most.',
      'Press Analyze to ask a question of the data. The results appear on a sheet of their own, linked to the table. Edit a value and every result and graph that uses it updates.',
      'The navigator on the left lists every table with its results and graphs underneath. The tabs above each sheet switch between a table, its results and its graphs.',
      'Layouts put several graphs on one page to make a figure. Projects are saved in this browser as you work; use File to save a copy to your computer or to back up every project.',
    ],
    related: ['tables-choose', 'idea-p', 'graphs-basics'],
    keywords: 'getting started overview navigator tour',
  },
  {
    id: 'keyboard',
    title: 'Keyboard shortcuts',
    group: 'Start here',
    summary: 'Press Ctrl+/ (Cmd+/ on a Mac) for the full list. Ctrl+K jumps to any sheet or command, and F1 opens this help.',
    keywords: 'shortcuts keys hotkeys',
  },
  {
    id: 'privacy',
    title: 'Where your data is kept',
    group: 'Start here',
    summary: 'Everything stays on your computer. Projects are kept in this browser and nothing is uploaded.',
    body: [
      'LDGraph runs entirely in your browser. Your tables, results and graphs are saved in the browser\'s own storage on this computer, and LDGraph has no server to send them to.',
      'Browser storage belongs to one browser on one computer. Use File, Back up all projects now and then, and save important projects to files you keep elsewhere.',
    ],
    keywords: 'privacy offline storage backup upload',
  },

  // ------------------------------------------------------------------ Data tables
  {
    id: 'tables-choose',
    title: 'Choosing a table type',
    group: 'Data tables',
    summary: 'Pick the table by how the data is arranged, not by the test you want. The right analyses follow.',
    body: [
      'XY: each row has an X value (dose, time, concentration) and one or more Y values. For curves, regression and standard curves.',
      'Column: one column per group, values listed down each column. For comparing groups: t tests, one-way ANOVA, nonparametric tests.',
      'Grouped: rows are one grouping factor and columns another, with replicates side by side. For two-way and three-way ANOVA.',
      'Contingency: counts of subjects in each combination of two categories. For chi-square and Fisher\'s exact test.',
      'Survival: time to an event for each subject, with a 1 for the event and 0 for censored. For Kaplan-Meier curves and the log-rank test.',
      'Parts of whole: values that add up to a total. For fractions and pie charts.',
      'Multiple variables: one row per subject and one column per variable. For correlation matrices, multiple regression and PCA.',
      'Nested: subcolumns (such as technical replicates) inside each group. For nested t tests and ANOVA.',
    ],
    keywords: 'xy column grouped contingency survival parts nested multiple variables table type',
  },
  {
    id: 'tables-replicates',
    title: 'Replicates and what counts as n',
    group: 'Data tables',
    summary: 'n is the number of independent experimental units, such as animals or separate cultures, not the number of measurements.',
    body: [
      'Measuring the same well three times gives three technical replicates of one sample. Treating them as three independent values makes P values far too small.',
      'Average technical replicates first, or keep them as subcolumns in a Nested table, which accounts for them properly.',
    ],
    related: ['analysis-nested'],
    keywords: 'technical biological replicate pseudoreplication sample size',
  },
  {
    id: 'tables-exclude',
    title: 'Excluding values',
    group: 'Data tables',
    summary: 'Right-click a value and choose Exclude to leave it out of analyses and graphs while keeping it in the table, shown in blue italics.',
    keywords: 'exclude outlier remove value',
  },
  {
    id: 'tables-summary',
    title: 'Entering means, SDs and n',
    group: 'Data tables',
    summary: 'Column and Grouped tables can hold summary data (mean with SD, SEM or CV, and n) when you only have the numbers from a paper or instrument.',
    body: ['Tests that compare means work from summary data. Tests that need every value, such as normality tests and nonparametric tests, are not offered for these tables.'],
    keywords: 'summary data mean sd sem n entered',
  },

  // ------------------------------------------------------------------ Ideas
  {
    id: 'idea-p',
    title: 'What a P value tells you',
    group: 'Ideas',
    summary: 'If there were truly no difference, the P value is how often random sampling alone would give a result at least as extreme as yours.',
    body: [
      'A small P value says your data would be surprising if there were no effect. It does not give the chance that the effect is real, and it says nothing about how big or important the effect is.',
      'LDGraph reports two-tailed P values and calls a result significant when P is below 0.05, unless you change alpha. Look at the confidence interval too: it shows the size of the effect and how precisely it is known.',
    ],
    cite: ['Wasserstein RL, Lazar NA (2016). The ASA statement on p-values: context, process, and purpose. Am Stat 70:129-133.'],
    related: ['idea-ci', 'idea-multiple'],
    keywords: 'p value significance alpha two-tailed',
  },
  {
    id: 'idea-ci',
    title: 'Confidence intervals',
    group: 'Ideas',
    summary: 'A 95% confidence interval is a range that, across many repeats of the experiment, would contain the true value 95% of the time.',
    body: ['A narrow interval means the effect is known precisely. An interval for a difference that excludes zero matches a P value below 0.05.'],
    keywords: 'confidence interval ci 95%',
  },
  {
    id: 'idea-sd-sem',
    title: 'SD, SEM and error bars',
    group: 'Ideas',
    summary: 'The SD describes how spread out the values are. The SEM describes how precisely the mean is known, and shrinks as n grows.',
    body: [
      'Show the SD when you want readers to see the scatter of the data. Show the 95% CI when you want them to judge the mean. The SEM is small and easy to misread; if you use it, say so in the legend.',
      'Better still, show every point: dot plots, box plots and violin plots let readers see the data itself.',
    ],
    cite: ['Cumming G, Fidler F, Vaux DL (2007). Error bars in experimental biology. J Cell Biol 177:7-11.'],
    keywords: 'sd sem standard deviation standard error error bars',
  },
  {
    id: 'idea-multiple',
    title: 'Multiple comparisons',
    group: 'Ideas',
    summary: 'The more tests you run, the more likely one comes out "significant" by chance. Multiple comparison methods correct for that.',
    body: [
      'After ANOVA, Tukey compares every pair of groups, Dunnett compares each group with a control, and Šídák or Bonferroni compare a set of pairs you choose. Holm-Šídák is more powerful than Šídák for the same pairs.',
      'For many separate tests, such as one per gene, controlling the false discovery rate (Benjamini-Hochberg or the two-stage method) keeps more true findings than Bonferroni.',
    ],
    cite: [
      'Kramer CY (1956). Extension of multiple range tests to group means with unequal numbers of replications. Biometrics 12:307-310.',
      'Dunnett CW (1955). A multiple comparison procedure for comparing several treatments with a control. J Am Stat Assoc 50:1096-1121.',
      'Benjamini Y, Hochberg Y (1995). Controlling the false discovery rate. J R Stat Soc B 57:289-300.',
    ],
    keywords: 'tukey dunnett bonferroni sidak holm fdr post hoc',
  },
  {
    id: 'idea-normal',
    title: 'Gaussian data and normality tests',
    group: 'Ideas',
    summary: 't tests and ANOVA assume the values (or residuals) come from a roughly Gaussian (normal) distribution. With small n, that is hard to check.',
    body: [
      'Normality tests have little power with fewer than about eight values per group, so a P value above 0.05 there proves little. With large n, they flag tiny departures that don\'t matter.',
      'If values are skewed and always positive (concentrations, titers), try a log transform: lognormal data become Gaussian on a log scale. Otherwise a nonparametric test makes fewer assumptions.',
    ],
    cite: [
      'Royston P (1995). Remark AS R94: a remark on algorithm AS 181, the W-test for normality. Appl Stat 44:547-551.',
      "D'Agostino RB, Belanger A, D'Agostino RB Jr (1990). A suggestion for using powerful and informative tests of normality. Am Stat 44:316-321.",
    ],
    related: ['analysis-normality', 'analysis-transform', 'analysis-nonparam'],
    keywords: 'normal gaussian normality shapiro lognormal skew',
  },
  {
    id: 'idea-paired',
    title: 'Paired and repeated measures',
    group: 'Ideas',
    summary: 'When the same subject is measured more than once, or subjects are matched, a paired or repeated-measures test uses that link and is usually much more powerful.',
    body: ['Put each subject on its own row. The paired t test, Wilcoxon signed-rank test, repeated-measures ANOVA and Friedman test all read rows as matched.'],
    keywords: 'paired repeated measures matched before after',
  },
  {
    id: 'idea-power',
    title: 'Sample size and power',
    group: 'Ideas',
    summary: 'Power is the chance that an experiment finds an effect that is really there. Sample size and power (on the toolbar) works out how many subjects you need, the power you have, or the smallest effect you can detect.',
    body: [
      'You need three things: the effect you want to be able to detect (a difference, hazard ratio or correlation), how variable the data are (an SD, or the proportion in the control group), and the alpha and power you want. The SD usually comes from a pilot study or published data.',
      'The answer is only as good as those guesses. Make a power curve table to see how quickly power falls if the real effect is smaller than you hope, and plan for some subjects to drop out.',
    ],
    checks: ['The SD and the effect come from real data, not from the result you hope for.', 'Allow for dropouts by adding them on top of the number calculated.'],
    defaults: 'Two-sided tests, alpha 0.05, power 0.8. t tests and ANOVA use the exact noncentral t and F distributions.',
    cite: ['Cohen J (1988). Statistical Power Analysis for the Behavioral Sciences, 2nd ed. Lawrence Erlbaum.', 'Schoenfeld D (1983). Sample-size formula for the proportional-hazards regression model. Biometrics 39:499-503.'],
    related: ['idea-p', 'analysis-ttest'],
    keywords: 'power sample size how many animals subjects n calculator planning grant protocol effect size',
  },

  {
    id: 'idea-doe',
    title: 'Designing an experiment',
    group: 'Ideas',
    summary: 'A designed experiment changes several settings at once in a planned pattern, so a few runs show which settings matter, how they interact, and where the best result lies. Design an experiment makes the table of runs.',
    body: [
      'List the factors (the settings you control, such as temperature, binder or mixing time) with the lowest and highest values worth trying. Then pick a design. Screening designs (fractional factorial, Plackett-Burman) find the few factors that matter among many. A full factorial also measures how factors interact. Central composite and Box-Behnken designs add a third level so the fit can curve, which is what you need to find an optimum.',
      'Center runs repeat the middle setting. They measure the run-to-run noise (pure error), so the analysis can test whether the model misses something (lack of fit). Run the experiment in the random order shown, so drifts in equipment or materials do not line up with any factor.',
      'Enter the results in the empty response columns and choose Analyze, then Fit a designed experiment. The profiler shows how each response changes with each factor; give each response a goal and Find best settings searches for the settings that best meet them all.',
    ],
    checks: ['Every combination of settings in the design is safe and possible to run.', 'Runs follow the randomized order.', 'Factor ranges are wide enough for their effects to show above the noise.'],
    defaults: 'Designs in standard order with the first factor changing fastest, then randomized. Fractions use the minimum-aberration generators tabulated by NIST. Central composite designs use a half fraction for five or more factors.',
    cite: [
      'NIST/SEMATECH e-Handbook of Statistical Methods, section 5.3: Choosing an experimental design. https://www.itl.nist.gov/div898/handbook/pri/section3/pri3.htm',
      'Plackett RL, Burman JP (1946). The design of optimum multifactorial experiments. Biometrika 33:305-25.',
      'Box GEP, Behnken DW (1960). Some new three level designs for the study of quantitative variables. Technometrics 2:455-75.',
    ],
    related: ['analysis-doe', 'idea-power'],
    keywords: 'doe design of experiments factorial fractional screening plackett burman central composite box behnken response surface rsm randomize run order center points qbd quality by design',
  },

  // ------------------------------------------------------------------ Graphs and layouts
  {
    id: 'graphs-basics',
    title: 'Making and formatting graphs',
    group: 'Graphs and layouts',
    summary: 'Each graph draws one data table and updates when the data changes. Click a part of the graph to select it, or right-click for its options.',
    body: [
      'Use Graph above a table to make a new graph, choosing a style from the previews. Format graph changes axes, colors, error bars and labels.',
      'Comparisons from an analysis can be drawn as brackets with stars or P values. Every data set keeps its own marker shape so the graph reads in black and white too.',
    ],
    related: ['graphs-export', 'layouts'],
    keywords: 'graph chart format axis error bars brackets',
  },
  {
    id: 'graphs-export',
    title: 'Exporting graphs for journals',
    group: 'Graphs and layouts',
    summary: 'Picture saves a graph or layout as vector PDF or SVG (text stays editable) or as 600 dpi PNG or TIFF.',
    body: ['Set the graph\'s width in millimetres to the journal\'s column width (often about 85 mm for one column and 175 mm for two) so text prints at the size you chose.'],
    keywords: 'export pdf svg png tiff dpi journal figure',
  },
  {
    id: 'graphs-digitize',
    title: 'Reading numbers off a graph picture',
    group: 'Graphs and layouts',
    summary: 'When all you have is a picture of a graph, from a paper, a slide or a screenshot, File, Read data from a graph picture turns its points back into a table you can analyze and redraw.',
    body: [
      'Drop or paste the picture, then mark two labelled ticks on each axis and type their values. Tick Log scale for a log axis. Then click each point; add a data set for each series, and take back a wrong click with Ctrl+Z. The magnifier beside the pointer helps you hit the centre of each marker.',
      'Values are rounded to what one pixel can tell apart, so a bigger, sharper picture gives more exact numbers. The picture must be upright, and it never leaves your computer.',
      'Claude can do the same through the LDGraph connector: give it the picture and ask it to read the points and make a project. It writes the table, draws the graph again, and gives you a link. Either way, check the redrawn graph against the picture before you rely on the numbers, and say in your methods that values were read from a figure.',
    ],
    checks: ['The redrawn graph lies on top of the original, point for point.', 'Error bars, if any, were read too, or left out on purpose.'],
    related: ['graphs-basics'],
    keywords: 'digitize digitise extract data from figure picture image screenshot paper plot points webplotdigitizer',
  },
  {
    id: 'layouts',
    title: 'Figure layouts',
    group: 'Graphs and layouts',
    summary: 'A layout arranges several graphs on one page with panel letters, as a grid or freely, with text and pictures.',
    keywords: 'layout figure panel letters arrange',
  },

  // ------------------------------------------------------------------ Analyses
  A('descriptive', {
    title: 'Descriptive statistics',
    summary: 'Summarizes each data set: n, mean, SD, SEM, median, quartiles, range, the 95% confidence intervals of the mean and median, the geometric and harmonic means, skewness and kurtosis.',
    checks: ['Look at the graph of the values before relying on the mean: skewed data are better described by the median.'],
    body: [
      'The CI of the median comes from the ranked values themselves, so its actual confidence is usually a little above 95%; the results show the exact level.',
      'The geometric mean and its CI are computed from the logarithms and back-transformed, so they need every value to be above zero. The geometric SD factor is how many times above or below the geometric mean a typical value lies.',
      'Skewness is 0 for a symmetric distribution and kurtosis is 0 for a Gaussian one (excess kurtosis).',
    ],
    defaults: '95% confidence intervals; quartiles by the (n+1)p rule (Hyndman and Fan type 6), the usual convention in biostatistics; sample-adjusted skewness G1 and kurtosis G2.',
    cite: [
      'Hyndman RJ, Fan Y (1996). Sample quantiles in statistical packages. Am Stat 50:361-365.',
      'Joanes DN, Gill CA (1998). Comparing measures of sample skewness and kurtosis. The Statistician 47:183-189.',
      'Conover WJ (1999). Practical Nonparametric Statistics, 3rd ed. Wiley. Section 3.2.',
    ],
    related: ['idea-sd-sem'],
    keywords: 'mean median sd sem quartiles summary',
  }),
  A('ttest', {
    title: 't test',
    summary: 'Compares the means of two groups. Unpaired for independent groups, Welch when their SDs may differ, paired when values are matched by row.',
    body: [
      'The result gives the difference between means with its 95% confidence interval and a two-tailed P value.',
      'If the SDs look different, Welch\'s t test is the safer choice, and costs very little power when they are equal.',
    ],
    checks: [
      'Values in each group (or the paired differences) are roughly Gaussian.',
      'For the ordinary unpaired test, both groups have similar SDs.',
      'Each value is independent of the others, except for the pairing you told LDGraph about.',
    ],
    defaults: 'Two-tailed, alpha 0.05, 95% CI. The ordinary unpaired test pools the two SDs.',
    cite: ['Student (1908). The probable error of a mean. Biometrika 6:1-25.', 'Welch BL (1947). The generalization of Student\'s problem when several different population variances are involved. Biometrika 34:28-35.'],
    related: ['analysis-nonparam', 'idea-normal', 'idea-paired'],
    keywords: 'student unpaired paired welch two groups compare means',
  }),
  A('anova1', {
    title: 'One-way ANOVA',
    summary: 'Asks whether three or more groups could share one mean. A small P value says at least one differs; multiple comparisons say which.',
    body: [
      'Ordinary ANOVA assumes equal SDs. If they differ, choose Welch or Brown-Forsythe ANOVA with Games-Howell or Dunnett T3 comparisons.',
      'If each row is one subject measured in every group, choose repeated measures. LDGraph applies the Geisser-Greenhouse correction unless you assume sphericity.',
    ],
    checks: [
      'Residuals (each value minus its group mean) are roughly Gaussian.',
      'The groups have similar SDs (unless you chose Welch or Brown-Forsythe ANOVA).',
      'Values are independent, or you chose repeated measures for matched rows.',
    ],
    defaults: 'Two-tailed, alpha 0.05, Tukey-Kramer comparisons of every pair, 95% CIs. The Brown-Forsythe test for equal SDs is reported.',
    cite: [
      'Brown MB, Forsythe AB (1974). Robust tests for the equality of variances. J Am Stat Assoc 69:364-367.',
      'Welch BL (1951). On the comparison of several mean values: an alternative approach. Biometrika 38:330-336.',
      'Greenhouse SW, Geisser S (1959). On methods in the analysis of profile data. Psychometrika 24:95-112.',
    ],
    related: ['idea-multiple', 'analysis-nonparam'],
    keywords: 'anova f test tukey dunnett welch brown-forsythe repeated measures three groups',
  }),
  A('onesample', {
    title: 'One sample t and Wilcoxon test',
    summary: 'Compares the mean (t test) or median (Wilcoxon signed-rank) of one data set with a value you expect, such as 100% or a ratio of 1.',
    checks: ['For the t test, values are roughly Gaussian. For ratios, consider testing the log of the values against 0.'],
    defaults: 'Two-tailed, alpha 0.05, 95% CI.',
    cite: ['Wilcoxon F (1945). Individual comparisons by ranking methods. Biometrics Bulletin 1:80-83.'],
    keywords: 'hypothetical value one sample signed rank',
  }),
  A('nonparam', {
    title: 'Mann-Whitney, Wilcoxon, Kruskal-Wallis and Friedman',
    summary: 'Compare groups by ranks instead of values, so they don\'t assume a Gaussian distribution. Two groups: Mann-Whitney (unpaired) or Wilcoxon (paired). More: Kruskal-Wallis or Friedman, then Dunn\'s comparisons.',
    body: ['Rank tests answer a slightly different question from t tests: whether values in one group tend to be larger. They have less power with small samples, and with n of 3 or less per group they can never reach P < 0.05.'],
    checks: ['Values are independent (or matched by row for Wilcoxon and Friedman).', 'To read the result as a difference in medians, the groups should have similar shapes.'],
    defaults: 'Two-tailed, alpha 0.05; exact P values for small samples without ties, otherwise the normal approximation.',
    cite: [
      'Mann HB, Whitney DR (1947). On a test of whether one of two random variables is stochastically larger than the other. Ann Math Stat 18:50-60.',
      'Kruskal WH, Wallis WA (1952). Use of ranks in one-criterion variance analysis. J Am Stat Assoc 47:583-621.',
      'Dunn OJ (1964). Multiple comparisons using rank sums. Technometrics 6:241-252.',
    ],
    keywords: 'nonparametric rank mann whitney kruskal wallis friedman dunn wilcoxon',
  }),
  A('frequency', {
    title: 'Frequency distribution',
    summary: 'Counts how many values fall in each bin, as counts, percents or fractions, optionally cumulative. Graph it as a histogram.',
    keywords: 'histogram bins counts cumulative',
  }),
  A('outliers', {
    title: 'Identify outliers (Grubbs)',
    summary: 'Tests whether the most extreme value is further from the rest than chance would explain, assuming Gaussian data, and can repeat after removing it.',
    checks: ['Only remove an outlier for a reason you can state, such as a known technical failure. Report what you removed.', 'Assumes the other values are Gaussian.'],
    defaults: 'Alpha 0.05, two-sided.',
    cite: ['Grubbs FE (1969). Procedures for detecting outlying observations in samples. Technometrics 11:1-21.'],
    keywords: 'grubbs outlier extreme value',
  }),
  A('roc', {
    title: 'ROC curve',
    summary: 'Shows how well a measurement separates two groups (such as patients and controls) at every cutoff, with the area under the curve and its CI.',
    cite: ['DeLong ER, DeLong DM, Clarke-Pearson DL (1988). Comparing the areas under two or more correlated receiver operating characteristic curves. Biometrics 44:837-845.'],
    keywords: 'roc auc sensitivity specificity cutoff diagnostic',
  }),
  A('blandaltman', {
    title: 'Bland-Altman method comparison',
    summary: 'Compares two methods that measure the same thing: the average difference (bias) and the 95% limits of agreement.',
    checks: ['The differences should not grow with the size of the measurement; if they do, compare ratios or logs instead.'],
    cite: ['Bland JM, Altman DG (1986). Statistical methods for assessing agreement between two methods of clinical measurement. Lancet 327:307-310.'],
    keywords: 'bland altman agreement bias limits method comparison',
  }),
  A('gof', {
    title: 'Chi-square goodness of fit',
    summary: 'Compares observed counts in categories with the counts you expected, such as a 3:1 Mendelian ratio.',
    checks: ['Values are counts, not percents.', 'Expected counts should mostly be 5 or more.'],
    keywords: 'goodness of fit chi square expected ratio',
  }),
  A('padjust', {
    title: 'Correct a list of P values',
    summary: 'Adjusts P values that came from separate tests so that, taken together, they keep the error rate you expect. Enter one P value per row.',
    body: [
      'Bonferroni multiplies each P value by the number of tests. Holm does the same step by step from the smallest P value, and always finds at least as many significant results. Šídák and Holm-Šídák are slightly more powerful versions that assume the tests are independent.',
      'False discovery rate (FDR) methods report q values instead. A q value below 0.05 means that, among the results called discoveries, about 5% or fewer are expected to be false. Benjamini-Hochberg is the standard method; the two-stage method of Benjamini, Krieger and Yekutieli estimates how many null hypotheses are true and so finds a few more discoveries.',
    ],
    checks: ['Enter every P value from the family of tests, not only the small ones, or the correction is too lenient.'],
    defaults: 'Alpha and Q are 0.05.',
    cite: [
      'Holm S (1979). A simple sequentially rejective multiple test procedure. Scand J Stat 6:65-70.',
      'Benjamini Y, Hochberg Y (1995). Controlling the false discovery rate. J R Stat Soc B 57:289-300.',
      'Benjamini Y, Krieger AM, Yekutieli D (2006). Adaptive linear step-up procedures that control the false discovery rate. Biometrika 93:491-507.',
    ],
    keywords: 'multiple comparisons p value adjust correction bonferroni holm sidak fdr false discovery rate q value',
  }),
  A('normality', {
    title: 'Normality and lognormality tests',
    summary: 'Tests whether each data set looks Gaussian (or lognormal): Shapiro-Wilk, D\'Agostino-Pearson, Anderson-Darling and Kolmogorov-Smirnov.',
    checks: ['With fewer than about eight values these tests have little power: a large P value is not evidence of normality.'],
    defaults: 'Alpha 0.05.',
    cite: ['Royston P (1995). Remark AS R94. Appl Stat 44:547-551.', 'Stephens MA (1974). EDF statistics for goodness of fit and some comparisons. J Am Stat Assoc 69:730-737.'],
    related: ['idea-normal'],
    keywords: 'shapiro wilk dagostino anderson darling kolmogorov normal lognormal',
  }),
  A('correlation', {
    title: 'Correlation',
    summary: 'How closely two variables move together: Pearson r for straight-line relationships, Spearman or Kendall tau for any steadily rising or falling one.',
    checks: ['Pearson assumes both variables are roughly Gaussian and the relationship is a straight line.', 'Correlation says nothing about cause.'],
    defaults: 'Two-tailed P, 95% CI of r. Kendall tau-b uses the exact P with no ties and up to 33 pairs, otherwise a normal approximation corrected for ties.',
    cite: ['Kendall MG, Gibbons JD (1990). Rank Correlation Methods, 5th ed. Edward Arnold.'],
    keywords: 'pearson spearman kendall tau r correlation coefficient',
  }),
  A('linreg', {
    title: 'Simple linear regression',
    summary: 'Fits the best straight line through XY data: slope, intercept, R², their CIs, and whether the slope differs from zero.',
    checks: ['The points scatter evenly around the line (look at the residuals and the runs test).', 'Scatter is Gaussian and about the same at every X.', 'X is measured without much error; if not, use Deming regression.'],
    defaults: 'Least squares, 95% CIs, two-tailed P.',
    related: ['analysis-deming', 'analysis-nonlin'],
    keywords: 'linear regression slope intercept r squared line',
  }),
  A('deming', {
    title: 'Deming regression',
    summary: 'Fits a straight line when both X and Y are measured with error, such as when comparing two assays.',
    cite: ['Deming WE (1943). Statistical adjustment of data. Wiley.', 'Linnet K (1993). Evaluation of regression procedures for methods comparison studies. Clin Chem 39:424-432.'],
    keywords: 'deming errors in variables method comparison',
  }),
  A('nonlin', {
    title: 'Nonlinear regression (curve fit)',
    summary: 'Fits an equation such as a dose-response curve, exponential decay or Michaelis-Menten to XY data, with each parameter\'s value and 95% CI.',
    body: [
      'Choose the equation from the science, not from which fits best. Look at the curve on the graph: a fit can converge to numbers that make no sense.',
      'Compare models (for example a variable slope against a slope of 1) with the extra sum-of-squares F test, or test whether one curve fits all data sets with shared parameters.',
      'Hold a parameter constant when you know its value, such as a Bottom of 0 for normalized data. Constant parameters are not fitted and leave the degrees of freedom unchanged.',
      'Weight by 1/Y² when the scatter is a constant percent of Y, or by 1/Y when it grows with the square root of Y. Without weighting, the largest values dominate the fit in those cases.',
      'Choose User-defined equation to type your own, such as Y = Y0*exp(K*X) + C. Any name other than X becomes a parameter; give each a rough starting value.',
      'Find and remove outliers uses the ROUT method: a robust fit that stray points barely move, then a false discovery rate test (Q = 1% by default) of the points farthest from it. Flagged points are listed and the rest are fitted by least squares. A robust fit instead keeps every point but gives distant ones less weight.',
      'Profile-likelihood CIs follow the shape of the sum of squares, so they can be lopsided and are more accurate than the symmetrical CIs when the data barely define a parameter.',
    ],
    checks: ['The curve goes through the data, with points scattered evenly around it (runs test).', 'The data cover the whole curve: both plateaus for a sigmoid, enough time for a decay.', 'Parameter CIs are not absurdly wide.'],
    defaults: 'Least squares (Levenberg-Marquardt), no weighting, asymptotic and profile-likelihood 95% CIs.',
    cite: ['Motulsky H, Christopoulos A (2004). Fitting models to biological data using linear and nonlinear regression. Oxford University Press.', 'Motulsky HJ, Brown RE (2006). Detecting outliers when fitting data with nonlinear regression: a new method based on robust nonlinear regression and the false discovery rate. BMC Bioinformatics 7:123.', 'Venzon DJ, Moolgavkar SH (1988). A method for computing profile-likelihood-based confidence intervals. Appl Stat 37:87-94.', 'Marquardt DW (1963). An algorithm for least-squares estimation of nonlinear parameters. J Soc Ind Appl Math 11:431-441.'],
    keywords: 'curve fit nonlinear dose response ec50 ic50 exponential michaelis menten sigmoid',
  }),
  A('interpolate', {
    title: 'Interpolate a standard curve',
    summary: 'Reads unknown concentrations off a fitted standard curve, such as an ELISA or protein assay.',
    checks: ['Unknowns should fall inside the range of the standards; values outside it are extrapolations.'],
    keywords: 'standard curve elisa unknowns interpolate',
  }),
  A('auc', {
    title: 'Area under the curve',
    summary: 'The area under an XY curve by the trapezoid rule, above a baseline you set, with the peaks found along the way.',
    keywords: 'auc area trapezoid peak',
  }),
  A('rowstats', {
    title: 'Row statistics',
    summary: 'Mean, SD, SEM and n of each row, per data set or across them.',
    keywords: 'row mean replicates',
  }),
  A('anova2', {
    title: 'Two-way ANOVA',
    summary: 'For data grouped by two factors (such as genotype and treatment): tests each factor and whether they interact.',
    body: ['A significant interaction means the effect of one factor depends on the other; then the main effects are hard to read on their own.'],
    checks: ['Residuals are roughly Gaussian.', 'Groups have similar SDs.', 'Values are independent, or you chose repeated measures for matched subjects.'],
    defaults: 'Two-tailed, alpha 0.05; comparisons within each row, by Šídák when each row has two groups and Tukey when it has more, unless you choose otherwise.',
    cite: ['Maxwell SE, Delaney HD (2004). Designing experiments and analyzing data. 2nd ed. Erlbaum.'],
    related: ['idea-multiple'],
    keywords: 'two way anova interaction factorial',
  }),
  A('anova3', {
    title: 'Three-way ANOVA',
    summary: 'Tests three factors, each pair\'s interaction and the three-way interaction.',
    checks: ['Residuals are roughly Gaussian with similar SDs.', 'Every combination of factors has values.'],
    keywords: 'three way anova factorial',
  }),
  A('multit', {
    title: 'Multiple t or Mann-Whitney tests',
    summary: 'One t test (or Mann-Whitney test) per row of a Grouped table, with the false discovery rate or Holm-Šídák correction for the number of rows.',
    cite: ['Benjamini Y, Krieger AM, Yekutieli D (2006). Adaptive linear step-up procedures that control the false discovery rate. Biometrika 93:491-507.'],
    related: ['idea-multiple'],
    keywords: 'multiple t tests fdr per row genes',
  }),
  A('survival', {
    title: 'Kaplan-Meier survival and log-rank test',
    summary: 'Estimates the fraction surviving over time, allowing for subjects followed for different lengths of time, and compares groups with the log-rank test.',
    checks: ['Censoring (subjects lost or still alive at the end) is unrelated to their chance of the event.', 'For the hazard ratio, the hazards are roughly proportional: the curves don\'t cross.'],
    body: ['To read the percent surviving at particular times, such as 1, 2 and 5 years, enter the times under Survival at chosen times in the analysis parameters. Each gets its standard error and a 95% confidence interval.'],
    defaults: 'Log-rank (Mantel-Cox) test; hazard ratio by the Mantel-Haenszel method; log-rank test for trend with three or more groups; survival CIs by the log-log transform.',
    cite: ['Kaplan EL, Meier P (1958). Nonparametric estimation from incomplete observations. J Am Stat Assoc 53:457-481.', 'Kalbfleisch JD, Prentice RL (1980). The Statistical Analysis of Failure Time Data. Wiley.', 'Mantel N (1966). Evaluation of survival data and two new rank order statistics. Cancer Chemother Rep 50:163-170.'],
    related: ['analysis-cox'],
    keywords: 'survival kaplan meier log rank hazard ratio censored',
  }),
  A('contingency', {
    title: 'Chi-square and Fisher\'s exact test',
    summary: 'Asks whether the proportions in categories differ between groups, from a table of counts. Reports relative risk and odds ratio for 2×2 tables.',
    checks: ['Values are counts of independent subjects, not percents.', 'For chi-square, expected counts should mostly be 5 or more; otherwise use Fisher\'s exact test.'],
    defaults: 'Two-sided; Fisher\'s exact test for 2×2 tables.',
    cite: ['Fisher RA (1922). On the interpretation of χ² from contingency tables. J R Stat Soc 85:87-94.'],
    keywords: 'chi square fisher exact contingency odds ratio relative risk mcnemar',
  }),
  A('fraction', {
    title: 'Fraction of total',
    summary: 'Each value as a fraction or percent of its column total, with confidence intervals when the values are counts.',
    keywords: 'percent fraction total parts',
  }),
  A('nested', {
    title: 'Nested t test and one-way ANOVA',
    summary: 'Compares groups when each subject contributes several technical replicates, treating subjects (not replicates) as the experimental unit.',
    checks: ['Subjects are independent of one another.', 'Replicates within a subject are roughly Gaussian with similar scatter.'],
    related: ['tables-replicates'],
    keywords: 'nested hierarchical technical replicates mixed model',
  }),
  A('multireg', {
    title: 'Multiple linear regression',
    summary: 'Predicts one variable from several others at once, with each coefficient\'s CI and P value.',
    checks: ['Residuals are roughly Gaussian with even scatter.', 'Predictors are not too strongly correlated with each other.'],
    keywords: 'multiple regression predictors coefficients',
  }),
  A('logistic', {
    title: 'Simple and multiple logistic regression',
    summary: 'Predicts a yes/no outcome (coded 1 and 0) from one or more variables, giving odds ratios.',
    checks: ['The outcome column holds only 0 and 1.', 'Roughly ten events or more per predictor.'],
    keywords: 'logistic regression odds ratio binary outcome',
  }),
  A('glm', {
    title: 'General linear model (ANCOVA)',
    summary: 'Tests factors and measured covariates together, such as site and coating with tablet hardness as a covariate, and gives means adjusted for the covariates.',
    body: [
      'Choose the outcome, then mark each other variable as a factor (groups, such as site or coating) or a covariate (a measured number, such as hardness or body weight). Text columns are always factors. With factors alone this is a factorial ANOVA that copes with unequal group sizes; with a covariate it is an analysis of covariance (ANCOVA).',
      'Each effect is tested with Type III sums of squares: how much worse the model fits without that term, with everything else kept in. This is the usual choice when groups have different sizes.',
      'LS means (least-squares means) are the mean of each level predicted by the model, with the covariates held at their averages and the other factors weighted equally. They answer "how would the groups compare if they had the same hardness?" Differences between LS means use the Tukey-Kramer adjustment when a factor has more than two levels.',
    ],
    checks: [
      'Residuals are roughly Gaussian with even scatter in every group.',
      'For ANCOVA, the covariate has the same slope in every group: run once with interactions between factors and covariates and check those terms are not significant.',
      'The covariate is measured before treatment, or is not changed by the factors.',
    ],
    defaults: 'Two-way interactions between factors, Type III tests, LS means at the covariate means with 95% CIs, Tukey-Kramer comparisons.',
    cite: ['Searle SR, Speed FM, Milliken GA (1980). Population marginal means in the linear model: an alternative to least squares means. Am Stat 34:216-21.', 'Searle SR (1987). Linear Models for Unbalanced Data. Wiley.'],
    keywords: 'general linear model glm ancova covariate factorial unbalanced type iii ls means least squares marginal means adjusted means',
  }),
  A('poisson', {
    title: 'Poisson regression (counts)',
    summary: 'Predicts a count, such as colonies, cells, seizures or defects, from one or more variables, giving a rate ratio for each.',
    body: [
      'Counts are whole numbers that cannot go below zero, and their spread grows with their size, so ordinary regression fits them badly. Poisson regression models the logarithm of the expected count. Each coefficient becomes a rate ratio: how many times higher the count is for each unit of the predictor.',
      'When counts were taken over different times, areas or volumes, choose that column as the exposure. The model then compares rates per unit (per hour, per plate, per mL) rather than raw counts.',
      'A Poisson model assumes the variance equals the mean. Real counts often vary more. The dispersion in the results should be near 1; well above 1 means the P values are too small. The negative binomial model then fits an extra parameter for that spread, and quasi-Poisson keeps the Poisson estimates but widens the standard errors.',
    ],
    checks: ['The outcome holds whole-number counts, zero or more.', 'The dispersion is near 1, or you chose the negative binomial or quasi-Poisson.', 'Roughly ten events or more per predictor.'],
    defaults: 'Poisson with a log link, Wald 95% CIs and two-tailed P values. No exposure unless you choose one.',
    cite: ['McCullagh P, Nelder JA (1989). Generalized Linear Models, 2nd ed. Chapman & Hall.', 'Cameron AC, Trivedi PK (2013). Regression Analysis of Count Data, 2nd ed. Cambridge University Press.'],
    keywords: 'poisson regression count rate ratio negative binomial overdispersion quasi exposure offset',
  }),
  A('doe', {
    title: 'Fit a designed experiment (DOE)',
    summary: 'Fits a factorial or response surface model to the runs of a designed experiment, tests each effect, finds the stationary point and gives a prediction profiler with desirability.',
    body: [
      'Mark which columns are factors (the settings) and which are responses (the results). Each factor is coded from −1 at its low setting to +1 at its high setting, so coefficients are comparable: each is half the change in the response from low to high. Run order columns are left out.',
      'The model is the richest the design supports unless you choose: squared terms when every factor has three or more levels, else two-factor interactions, else main effects. The effects table tests each term; with repeated center runs it also tests lack of fit against pure error. Predicted R squared (from PRESS) shows how well the model predicts runs it did not see; far below R squared means the model is overfit.',
      'For a response surface, the stationary point is where the surface is flat: a maximum, a minimum or a saddle, judged from the eigenvalues of the curvature. Check whether it lies inside the region you tested.',
      'The profiler draws each response against each factor with the others held at the current settings, with 95% confidence bands. Drag across a panel or type a setting. Give a goal to each response (maximize, minimize or hit a target, with the range that is acceptable) and the overall desirability, the geometric mean of the individual ones, guides Find best settings.',
    ],
    checks: [
      'Lack of fit is not significant, and predicted R squared is not far below R squared.',
      'Residuals show no pattern against run order.',
      'Best settings are inside the region tested: the model knows nothing outside it.',
    ],
    defaults: 'Least squares on coded factors, two-tailed t tests for coefficients with 95% CIs, F tests for each term (Type III), lack of fit against pure error, Derringer-Suich desirability.',
    cite: [
      'Box GEP, Wilson KB (1951). On the experimental attainment of optimum conditions. J R Stat Soc B 13:1-45.',
      'Derringer G, Suich R (1980). Simultaneous optimization of several response variables. J Qual Technol 12:214-9.',
      'NIST/SEMATECH e-Handbook of Statistical Methods, section 5.4: Analysis of DOE data. https://www.itl.nist.gov/div898/handbook/pri/section4/pri4.htm',
    ],
    related: ['idea-doe'],
    keywords: 'doe design of experiments factorial response surface rsm central composite box behnken profiler desirability optimize optimum stationary point lack of fit pure error coded qbd design space',
  }),
  A('spc', {
    title: 'Control chart and process capability',
    summary: 'Shows whether a process is stable over time (in statistical control), flags points that suggest a special cause, and measures how well the process fits its specification limits (Cp, Cpk, Pp, Ppk).',
    body: [
      'Enter the measurements down a column in the order they were made. With one value per time point the chart plots each value and the moving range between neighbours (I-MR). With subgroups, such as five tablets sampled every 15 minutes, set the values per subgroup: the chart plots each subgroup mean with the range (up to 9 per subgroup) or the SD (10 or more).',
      'Control limits sit 3 sigma either side of the center line, with sigma estimated from the variation within subgroups (or between neighbouring values). They describe what the process does, not what it should do, so they are different from specification limits. Run rules look for patterns that are unlikely when only common-cause variation is present: the Western Electric rules flag a point beyond 3 sigma, two of three beyond 2 sigma, four of five beyond 1 sigma, or eight in a row on one side.',
      'Capability compares the spread of the process with the specification. Cp is the tolerance width divided by six within-subgroup SDs; Cpk also accounts for how far the mean is from the center, using the nearer limit. Pp and Ppk do the same with the overall SD, which includes drift between subgroups. A Cpk of 1.33 or more is a common minimum; 1.0 means about 2,700 parts per million fall outside when centred.',
    ],
    checks: [
      'The process is in control before capability is judged: indices from an unstable process do not predict the future.',
      'Values are roughly Gaussian: check a histogram or a normality test.',
      'Subgroups are made of units produced close together, so the within-subgroup SD reflects short-term noise.',
    ],
    defaults: 'Chart chosen by subgroup size (1: I-MR, 2 to 9: mean and range, 10 to 25: mean and SD), 3-sigma limits, Western Electric rules, 95% CIs for Cp (chi-square) and for Cpk and Ppk (Bissell).',
    cite: [
      'Montgomery DC (2019). Introduction to Statistical Quality Control, 8th ed. Wiley.',
      'Nelson LS (1984). The Shewhart control chart: tests for special causes. J Qual Technol 16:237-9.',
      'Bissell AF (1990). How reliable is your capability index? Appl Stat 39:331-40.',
      'NIST/SEMATECH e-Handbook of Statistical Methods, section 6.3: Univariate and multivariate control charts. https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc3.htm',
    ],
    related: ['analysis-gaugerr', 'analysis-distfit'],
    keywords: 'spc control chart shewhart xbar r s individuals moving range imr capability cp cpk pp ppk cpm western electric nelson rules special cause process stability qc quality cpv continued process verification',
  }),
  A('gaugerr', {
    title: 'Gauge R&R (measurement system analysis)',
    summary: 'Splits the variation in a measurement study into the measurement system (repeatability and reproducibility) and the real differences between parts.',
    body: [
      'Choose several parts (tablets, samples) that span the usual range, and have each operator measure each part two or three times in random order. Enter one row per measurement, with columns for the part, the operator and the result.',
      'Repeatability is the spread when the same operator measures the same part again. Reproducibility is the extra spread between operators, including any part-by-operator interaction. Together they are the gauge R&R. The ANOVA method estimates each from the mean squares; when the interaction is clearly not significant (P above 0.25) it is pooled into repeatability.',
      'Judge the result as a share of the study variation (under 10% is acceptable, 10% to 30% may be acceptable depending on use, over 30% is not), and as a share of the tolerance when you give it. The number of distinct categories says how many groups of parts the system can tell apart; 5 or more is the usual minimum.',
    ],
    checks: ['The parts cover the range seen in production, or % study variation looks better or worse than it is.', 'Every operator measures every part the same number of times, without knowing which part it is.'],
    defaults: 'ANOVA method, interaction pooled when P > 0.25, study variation as 6 SD, number of distinct categories as 1.41 × part SD ÷ gauge SD (rounded down).',
    cite: ['Automotive Industry Action Group (2010). Measurement Systems Analysis Reference Manual, 4th ed.', 'Burdick RK, Borror CM, Montgomery DC (2005). Design and Analysis of Gauge R&R Studies. SIAM/ASA.'],
    related: ['analysis-spc'],
    keywords: 'gauge gage r&r grr msa measurement system analysis repeatability reproducibility operator variance components ndc distinct categories precision tolerance',
  }),
  A('stability', {
    title: 'Stability and shelf life',
    summary: 'Estimates a shelf life from a stability study: how long the batch means stay inside the acceptance limit, judged by the 95% confidence bound of a fitted line, as described in ICH Q1E.',
    body: [
      'Use an XY table. Enter the storage time as X (months, for example) and each batch as a data set, with replicate results side by side. Give the acceptance criterion: a lower limit for something that falls over time, such as assay, an upper limit for something that rises, such as a degradation product, or both.',
      'First the batches are tested for poolability. An analysis of covariance compares the slopes, and if they agree, the intercepts. Each test uses a significance level of 0.25 rather than 0.05, so that batches are only combined when there is little sign that they differ. The result is one of three models: separate lines for each batch, a common slope with separate intercepts, or a single pooled line.',
      'The shelf life is the earliest time at which the one-sided 95% confidence bound of the mean line meets the limit. With separate lines, the shortest batch decides. With both a lower and an upper limit, each side uses a 97.5% bound. The chart shows the results, the lines, the bounds and where the bound crosses the limit. ICH Q1E allows extrapolation beyond the data only with care: up to twice the time covered, and at most 12 months beyond it.',
    ],
    checks: [
      'The change over time is close to a straight line. If it curves, transform the results (for example log for a first-order loss) before fitting.',
      'Results scatter evenly about the lines, with the same spread at every time.',
      'There are at least three batches for a registration claim; with fewer, the poolability tests have little power.',
    ],
    defaults: 'Poolability tested at the 0.25 level (slopes first, then intercepts), one-sided 95% confidence bound of the mean (97.5% each side with two limits), shelf life searched up to five times the longest time tested.',
    cite: [
      'ICH Q1E (2003). Evaluation for stability data. International Council for Harmonisation, step 4 guideline, appendix B.',
      'Chow SC (2007). Statistical Design and Analysis of Stability Studies. Chapman & Hall/CRC.',
      'Ruberg SJ, Hsu JC (1992). Multiple comparison procedures for pooling batches in stability studies. Technometrics 34:465-72.',
    ],
    related: ['analysis-linreg', 'analysis-spc'],
    keywords: 'stability shelf life expiry expiration dating ich q1e q1a batch pooling poolability ancova degradation assay impurity retest period drug product',
  }),
  A('cluster', {
    title: 'Cluster analysis',
    summary: 'Groups rows (samples, patients, batches) that are alike across several variables, without being told the groups in advance.',
    body: [
      'Hierarchical clustering starts with every row on its own and joins the two closest rows or groups, step by step, into a tree (a dendrogram). Cutting the tree at some height gives the clusters. Ward linkage joins the pair that adds least to the spread within clusters and tends to give compact groups of similar size; average, complete and single linkage measure the distance between groups in other ways.',
      'k-means splits the rows into k groups around k centers, moving the centers until each row sits with its nearest one. It suits many rows. The answer is the best of 100 starts, so it is the same every time.',
      'How many clusters? The silhouette width says how much closer each row is to its own cluster than to the next one (1 is perfect, 0 is on the boundary). The analysis tries 2 to 10 clusters and picks the best mean silhouette unless you set the number. Above 0.5 is reasonable structure; below 0.25 suggests no real clusters.',
      'To see the clusters, make a cell plot of the same table and tick Cluster rows and columns: rows and variables are reordered with their trees drawn alongside (a clustered heatmap).',
    ],
    checks: ['Standardize variables measured in different units, or the one with the largest numbers decides the clusters.', 'Clusters are always found, even in data without real groups: check the silhouette width.'],
    defaults: 'Hierarchical clustering, Ward linkage, Euclidean distance on standardized variables (z-scores), number of clusters by the best mean silhouette width.',
    cite: ['Ward JH (1963). Hierarchical grouping to optimize an objective function. J Am Stat Assoc 58:236-44.', 'Rousseeuw PJ (1987). Silhouettes: a graphical aid to the interpretation and validation of cluster analysis. J Comput Appl Math 20:53-65.', 'Arthur D, Vassilvitskii S (2007). k-means++: the advantages of careful seeding. Proc ACM-SIAM SODA:1027-35.'],
    keywords: 'cluster clustering hierarchical dendrogram ward k-means kmeans silhouette heatmap groups unsupervised',
  }),
  A('pca', {
    title: 'Principal component analysis',
    summary: 'Finds the few directions that capture most of the variation across many variables, for spotting patterns and groups.',
    keywords: 'pca principal components dimensionality loadings scores',
  }),
  A('cox', {
    title: 'Cox proportional hazards regression',
    summary: 'Relates survival to one or more variables at once, giving a hazard ratio for each.',
    checks: ['Hazards are proportional over time.', 'Roughly ten events or more per variable.'],
    cite: ['Cox DR (1972). Regression models and life-tables. J R Stat Soc B 34:187-220.'],
    keywords: 'cox proportional hazards survival regression',
  }),
  A('equivalence', {
    title: 'Equivalence test (TOST)',
    summary: 'Shows that two means are the same within bounds you set in advance, such as a new batch against a reference lot or a new method against the old one.',
    body: [
      'A t test that finds no difference does not show that two means are the same: a small or noisy experiment finds no difference too. An equivalence test turns the question around and asks whether the difference is smaller than the smallest difference that would matter.',
      'It runs two one-sided t tests, one against each bound. The means are equivalent when both are significant, which is the same as the 90% confidence interval of the difference lying wholly inside the bounds.',
    ],
    checks: ['Choose the bounds before you see the data, from what matters scientifically or from a specification.', 'Values in each group are roughly Gaussian.'],
    defaults: 'Alpha 0.05 for each one-sided test, so a 90% CI of the difference. The difference is the second data set minus the first. Unpaired with pooled SD unless you choose Welch or paired.',
    cite: ['Schuirmann DJ (1987). A comparison of the two one-sided tests procedure and the power approach for assessing the equivalence of average bioavailability. J Pharmacokinet Biopharm 15:657-680.'],
    related: ['analysis-ttest', 'idea-ci'],
    keywords: 'equivalence tost bioequivalence comparability two one-sided tests margin',
  }),
  A('distfit', {
    title: 'Fit a distribution and tolerance interval',
    summary: 'Fits normal, lognormal, gamma, Weibull and exponential distributions to each data set, ranks them by AICc, and gives the normal tolerance interval.',
    body: [
      'Each distribution is fitted by maximum likelihood. The lowest AICc fits best, and the Akaike weight is the chance that each one is the best of those tried. Lognormal, gamma, Weibull and exponential need every value above zero.',
      'A tolerance interval is not a confidence interval of the mean. It is the range expected to hold a stated share of all future values (say 95% of the population), with 95% confidence. Manufacturing uses it to set or check specification limits.',
    ],
    checks: ['The tolerance interval assumes a Gaussian population. If a lognormal fits much better, analyze the logarithms instead.', 'Values are independent, such as one value per batch.'],
    defaults: 'Two-sided tolerance interval covering 95% of the population with 95% confidence, exact factor.',
    cite: ['Odeh RE, Owen DB (1980). Tables for Normal Tolerance Limits, Sampling Plans and Screening. Marcel Dekker.', 'Burnham KP, Anderson DR (2002). Model Selection and Multimodel Inference, 2nd ed. Springer.'],
    related: ['analysis-normality', 'idea-normal'],
    keywords: 'distribution fit weibull gamma lognormal exponential tolerance interval specification limits aicc',
  }),
  A('kappa', {
    title: "Agreement between two raters (Cohen's kappa)",
    summary: 'Measures how well two raters, readers or methods agree on categories, beyond the agreement expected by chance.',
    body: [
      'Enter a square table: the rows are rater 1\'s categories and the columns rater 2\'s, in the same order, so the diagonal holds the agreements. Kappa is 1 for perfect agreement and 0 for agreement no better than chance.',
      'For ordered categories (such as scores of 0 to 3), weighted kappa gives partial credit to near misses: linear weights in proportion to the distance, quadratic weights more strongly.',
    ],
    checks: ['Each subject is rated once by each rater, independently.', 'Kappa depends on how common each category is, so compare kappas only between similar samples.'],
    defaults: 'Unweighted kappa, 95% CI, two-tailed z test of kappa = 0.',
    cite: ['Cohen J (1960). A coefficient of agreement for nominal scales. Educ Psychol Meas 20:37-46.', 'Fleiss JL, Cohen J, Everitt BS (1969). Large sample standard errors of kappa and weighted kappa. Psychol Bull 72:323-327.', 'Landis JR, Koch GG (1977). The measurement of observer agreement for categorical data. Biometrics 33:159-174.'],
    related: ['analysis-contingency', 'analysis-blandaltman'],
    keywords: 'kappa agreement raters inter-rater reliability weighted cohen',
  }),
  A('cmh', {
    title: 'Stratified 2×2 tables (Cochran-Mantel-Haenszel)',
    summary: 'Combines several 2×2 tables, one per stratum such as site, batch or sex, into one odds ratio and one test, so the strata cannot confound the result.',
    body: [
      'Enter each stratum as a pair of rows (rows 1 and 2, then 3 and 4), with the same two groups in the same order every time, and the two outcomes as the columns.',
      'The Breslow-Day test asks whether the odds ratio is the same in every stratum. If it is not, report each stratum\'s odds ratio rather than the common one.',
    ],
    checks: ['The groups and outcomes are in the same order in every stratum.', 'Each subject is counted once.'],
    defaults: 'No continuity correction, 95% CI of the common odds ratio (Robins, Breslow and Greenland).',
    cite: ['Mantel N, Haenszel W (1959). Statistical aspects of the analysis of data from retrospective studies of disease. J Natl Cancer Inst 22:719-748.', 'Robins J, Breslow N, Greenland S (1986). Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. Biometrics 42:311-323.'],
    related: ['analysis-contingency'],
    keywords: 'mantel haenszel cochran stratified odds ratio breslow day confounding',
  }),
  A('transform', {
    title: 'Transform',
    summary: 'Makes a new table with each value transformed, such as log, reciprocal or square root, or with your own factor and offset.',
    keywords: 'log transform reciprocal square root',
  }),
  A('normalize', {
    title: 'Normalize',
    summary: 'Makes a new table that rescales each data set, for example so the smallest value is 0% and the largest 100%.',
    keywords: 'normalize percent scale',
  }),
];

export function topicById(id: string): HelpTopic | undefined {
  return TOPICS.find((t) => t.id === id);
}

export function topicForAnalysis(type: AnalysisType): HelpTopic | undefined {
  return TOPICS.find((t) => t.analysis === type);
}

/** Topics matching a search, best first: title words, then keywords and summary. */
export function searchTopics(q: string, local: (t: HelpTopic) => HelpTopic = (t) => t): HelpTopic[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return TOPICS;
  const scored = TOPICS.map((t) => {
    // The translated title and summary count, and so do the English ones and keywords.
    const l = local(t);
    const title = (l.title === t.title ? t.title : `${l.title} ${t.title}`).toLowerCase();
    const rest = `${t.keywords ?? ''} ${t.summary} ${l.summary === t.summary ? '' : l.summary}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += title.startsWith(w) ? 4 : 3;
      else if (rest.includes(w)) score += 1;
      else return { t, score: -1 };
    }
    return { t, score };
  });
  return scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.t);
}
