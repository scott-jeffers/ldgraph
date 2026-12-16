/** What's new, newest first. Shown after an update and from the version link. */
export const RELEASES: { version: string; date: string; notes: string[] }[] = [
  {
    version: '0.7.0',
    date: '2026-12-16',
    notes: [
      'Enter XY, Column and Grouped tables as summary data: mean with SD, SEM or %CV (with or without n), or mean with error values or limits. Choose this when you create the table.',
      't tests, one-way and two-way ANOVA, multiple t tests and curve fits work from mean, SD and n, and give the same results as the raw values would.',
      'Summary tables open from .pzfx and .prism files, so every table in the test collection now comes in.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-16',
    notes: [
      'Open Prism 10 project files (.prism): their data tables come in, including Multiple variables and Nested tables.',
      '.pzfx files bring in and save every table type they can hold: XY, Column, Grouped, Contingency, Survival and Parts of whole.',
      'Tables entered as mean with SD, SEM or CV are listed as not imported yet, so nothing is left out silently.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-16',
    notes: [
      'Every table type is here: Grouped, Contingency, Survival, Parts of whole, Multiple variables and Nested, each with sample data.',
      'Two-way ANOVA with Šídák or Tukey comparisons, and multiple t tests with Holm-Šídák or false discovery rate.',
      'Kaplan-Meier survival curves with log-rank and Gehan-Breslow-Wilcoxon tests and hazard ratios.',
      "Chi-square and Fisher's exact tests with relative risk and odds ratio; fraction of total with pie and donut charts.",
      'Nested t test and nested one-way ANOVA (mixed model), and correlation matrices.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-16',
    notes: [
      'Nonlinear regression: dose-response (EC50 and IC50), exponential decay and growth, Michaelis-Menten, Gaussian and more, drawn on the graph.',
      'Interpolate unknowns from a standard curve.',
      'Rank tests: Mann-Whitney, Wilcoxon, Kruskal-Wallis and Friedman, with Dunn multiple comparisons.',
      'Normality and lognormality tests, correlation (Pearson and Spearman), and area under the curve.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-16',
    notes: [
      'Examples: open real, openly licensed data from published research to try LDGraph. Find them in the toolbar or when you start a new table.',
      'Each example keeps credit to its authors, with its license and a link to the original file.',
      'XY graphs can use a logarithmic X axis. It turns on by itself for data like dose-response series.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-16',
    notes: [
      'Install LDGraph as an app. It works offline and opens .ldgraph and .pzfx files from your computer.',
      'Updates install themselves at a quiet moment, and your project and undo history come back as they were.',
      'Four looks to choose from under Look, including a dark mode.',
      'Long group names on graphs wrap onto two lines instead of rotating.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-16',
    notes: [
      'Column and XY data tables, t tests, one-way ANOVA with Tukey, linear regression, and publication graphs.',
      'Export and import data tables as .pzfx.',
    ],
  },
];
