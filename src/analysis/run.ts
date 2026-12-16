import type { Analysis, DataTable, YFormat } from '../model/types';
import { flatValues } from '../model/factory';
import { expandSummary, isSummary, Y_FORMATS } from '../model/summary';
import { analysisDef } from './registry';
import { anova2, contingency, fraction, multiT, nested, survival } from './tables';
import { auc, correlation, interpolate, nonlin, nonparam, normality } from './more';
import { label, pEq, sig, type AnalysisOutput, type KVRow } from './output';
export type { AnalysisOutput, KVRow, ResultTab, Comparison, Curve } from './output';
import { describe } from '../stats/descriptive';
import { tTest } from '../stats/ttest';
import { oneWayAnova } from '../stats/anova';
import { linearRegression, type LinearRegressionResult } from '../stats/regression';
import { fmt, fmtDf, formatP, pStars } from '../stats/format';

export function runAnalysis(a: Analysis, t: DataTable | undefined): AnalysisOutput {
  if (!t) return { tabs: [], error: 'The data table for this analysis was deleted.' };
  if (!isSummary(t)) return runRaw(a, t);
  // Summary data: analyses that only need means, SDs and n run on values that reproduce them exactly.
  const def = analysisDef(a.type, t.kind);
  const fi = Y_FORMATS[t.yFormat as Exclude<YFormat, 'replicates'>];
  if (def.rawOnly) return { tabs: [], error: `${def.name} needs the individual values. This table holds ${fi.label.toLowerCase()}.` };
  if (a.options.tKind === 'paired' && a.type === 'ttest') return { tabs: [], error: 'A paired t test needs the individual pairs of values. This table holds summary data, so choose an unpaired or Welch t test.' };
  const needsN = ['ttest', 'anova1', 'anova2', 'multit', 'auc'].includes(a.type);
  if (needsN && !fi.hasN) return { tabs: [], error: `This analysis needs the sample size of each mean. Change the table to a format with n (for example Mean, SD and n) and enter it.` };
  const out = runRaw(a, expandSummary(t));
  if (!out.error) {
    const note = fi.hasN ? `Computed from the entered ${fi.subs.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : 'Fitted to the entered means only; their error values are not used.';
    out.summary = out.summary ? `${out.summary} ${note}` : note;
  }
  return out;
}

function runRaw(a: Analysis, t: DataTable): AnalysisOutput {
  const idx = a.datasetIds.map((id) => t.datasets.findIndex((d) => d.id === id)).filter((i) => i >= 0);
  try {
    switch (a.type) {
      case 'descriptive':
        return descriptive(t, idx);
      case 'ttest':
        return ttest(a, t, idx);
      case 'anova1':
        return anova(t, idx);
      case 'linreg':
        return linreg(t, idx);
      case 'normality':
        return normality(a, t, idx);
      case 'nonparam':
        return nonparam(a, t, idx);
      case 'correlation':
        return correlation(a, t, idx);
      case 'auc':
        return auc(a, t, idx);
      case 'nonlin':
        return nonlin(a, t, idx);
      case 'interpolate':
        return interpolate(a, t, idx);
      case 'anova2':
        return anova2(t, idx);
      case 'multit':
        return multiT(a, t, idx);
      case 'survival':
        return survival(t, idx);
      case 'contingency':
        return contingency(a, t, idx);
      case 'fraction':
        return fraction(t, idx);
      case 'nested':
        return nested(t, idx);
    }
  } catch (e) {
    return { tabs: [], error: e instanceof Error ? e.message : String(e) };
  }
}

function descriptive(t: DataTable, idx: number[]): AnalysisOutput {
  const ds = idx.map((i) => describe(flatValues(t.datasets[i])));
  const row = (lbl: string, f: (d: (typeof ds)[number]) => string): KVRow => ({ label: lbl, values: ds.map(f) });
  return {
    tabs: [
      {
        name: 'Descriptive statistics',
        columns: idx.map((i) => label(t, i)),
        rows: [
          row('Number of values', (d) => String(d.n)),
          { label: '', section: true },
          row('Minimum', (d) => fmt(d.min)),
          row('25% Percentile', (d) => fmt(d.q1)),
          row('Median', (d) => fmt(d.median)),
          row('75% Percentile', (d) => fmt(d.q3)),
          row('Maximum', (d) => fmt(d.max)),
          { label: '', section: true },
          row('Mean', (d) => fmt(d.mean)),
          row('Std. Deviation', (d) => fmt(d.sd)),
          row('Std. Error of Mean', (d) => fmt(d.sem)),
          { label: '', section: true },
          row('Lower 95% CI of mean', (d) => fmt(d.ciLow)),
          row('Upper 95% CI of mean', (d) => fmt(d.ciHigh)),
          { label: '', section: true },
          row('Coefficient of variation', (d) => (Number.isFinite(d.cv) ? `${fmt(d.cv)}%` : '—')),
          row('Sum', (d) => fmt(d.sum)),
        ],
      },
    ],
  };
}

function ttest(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error('Choose exactly two data sets to compare.');
  const kind = a.options.tKind ?? 'unpaired';
  const [ia, ib] = idx;
  const r = tTest(flatValues(t.datasets[ia]), flatValues(t.datasets[ib]), kind);
  const A = label(t, ia);
  const B = label(t, ib);
  const testName = kind === 'paired' ? 'Paired t test' : kind === 'welch' ? "Unpaired t test with Welch's correction" : 'Unpaired t test';
  const rows: KVRow[] = [
    { label: 'Table analyzed', value: t.name },
    { label: 'Column A', value: A },
    { label: 'vs.', value: 'vs.' },
    { label: 'Column B', value: B },
    { label: testName, section: true },
    { label: 'P value', value: formatP(r.p) },
    { label: 'P value summary', value: pStars(r.p) },
    { label: 'Significantly different (P < 0.05)?', value: sig(r.p) },
    { label: 'One- or two-tailed P value?', value: 'Two-tailed' },
    { label: 't, df', value: `t=${fmt(Math.abs(r.t), 5)}, df=${fmtDf(r.df)}` },
  ];
  if (kind === 'paired') {
    rows.push(
      { label: 'Number of pairs', value: String(r.pairing!.nPairs) },
      { label: 'How big is the difference?', section: true },
      { label: 'Mean of differences (B − A)', value: fmt(r.diff) },
      { label: 'SD of differences', value: fmt(r.diffSE * Math.sqrt(r.pairing!.nPairs)) },
      { label: 'SEM of differences', value: fmt(r.diffSE) },
      { label: '95% confidence interval', value: `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}` },
      { label: 'R squared (partial eta squared)', value: fmt(r.rSquared) },
      { label: 'How effective was the pairing?', section: true },
      { label: 'Correlation coefficient (r)', value: fmt(r.pairing!.r) },
      { label: 'P value (one tailed)', value: formatP(r.pairing!.p) },
      { label: 'P value summary', value: pStars(r.pairing!.p) },
      { label: 'Was the pairing significantly effective?', value: sig(r.pairing!.p) },
    );
  } else {
    rows.push(
      { label: 'How big is the difference?', section: true },
      { label: `Mean of ${A}`, value: fmt(r.meanA) },
      { label: `Mean of ${B}`, value: fmt(r.meanB) },
      { label: 'Difference between means (B − A) ± SEM', value: `${fmt(r.diff)} ± ${fmt(r.diffSE)}` },
      { label: '95% confidence interval', value: `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}` },
      { label: 'R squared (eta squared)', value: fmt(r.rSquared) },
      { label: 'F test to compare variances', section: true },
      { label: 'F, DFn, Dfd', value: `${fmt(r.fTest!.F)}, ${r.fTest!.dfn}, ${r.fTest!.dfd}` },
      { label: 'P value', value: formatP(r.fTest!.p) },
      { label: 'P value summary', value: pStars(r.fTest!.p) },
      { label: 'Significantly different (P < 0.05)?', value: sig(r.fTest!.p) },
      { label: 'Data analyzed', section: true },
      { label: 'Sample size, column A', value: String(r.nA) },
      { label: 'Sample size, column B', value: String(r.nB) },
    );
  }
  const verb = r.p < 0.05 ? 'differ significantly' : 'do not differ significantly';
  return {
    tabs: [{ name: 'Table of results', rows }],
    comparisons: [{ a: ia, b: ib, p: r.p }],
    summary: `${A} and ${B} ${verb} (${testName.toLowerCase()}, P ${formatP(r.p).startsWith('<') ? formatP(r.p) : '= ' + formatP(r.p)}).`,
  };
}

function anova(t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error('Choose at least two data sets.');
  const r = oneWayAnova(idx.map((i) => flatValues(t.datasets[i])));
  const names = idx.map((i) => label(t, i));
  const main: KVRow[] = [
    { label: 'Table analyzed', value: t.name },
    { label: 'Data sets analyzed', value: names.join(', ') },
    { label: 'ANOVA summary', section: true },
    { label: 'F', value: fmt(r.F) },
    { label: 'P value', value: formatP(r.p) },
    { label: 'P value summary', value: pStars(r.p) },
    { label: 'Significant diff. among means (P < 0.05)?', value: sig(r.p) },
    { label: 'R squared', value: fmt(r.rSquared) },
    { label: 'Brown-Forsythe test', section: true },
    { label: 'F (DFn, DFd)', value: `${fmt(r.brownForsythe.F)} (${r.brownForsythe.dfn}, ${r.brownForsythe.dfd})` },
    { label: 'P value', value: formatP(r.brownForsythe.p) },
    { label: 'P value summary', value: pStars(r.brownForsythe.p) },
    { label: 'Are SDs significantly different (P < 0.05)?', value: sig(r.brownForsythe.p) },
  ];
  if (r.bartlett) {
    main.push(
      { label: "Bartlett's test", section: true },
      { label: 'Bartlett\'s statistic (corrected)', value: fmt(r.bartlett.chi2) },
      { label: 'P value', value: formatP(r.bartlett.p) },
      { label: 'P value summary', value: pStars(r.bartlett.p) },
      { label: 'Are SDs significantly different (P < 0.05)?', value: sig(r.bartlett.p) },
    );
  }
  main.push(
    { label: 'ANOVA table', section: true, values: ['SS', 'DF', 'MS', 'F (DFn, DFd)', 'P value'] },
    {
      label: 'Treatment (between columns)',
      values: [fmt(r.between.ss), String(r.between.df), fmt(r.between.ms), `F (${r.between.df}, ${r.within.df}) = ${fmt(r.F)}`, pEq(r.p)],
    },
    { label: 'Residual (within columns)', values: [fmt(r.within.ss), String(r.within.df), fmt(r.within.ms), '', ''] },
    { label: 'Total', values: [fmt(r.total.ss), String(r.total.df), '', '', ''] },
    { label: 'Data summary', section: true },
    { label: 'Number of treatments (columns)', value: String(idx.length) },
    { label: 'Number of values (total)', value: String(r.groups.reduce((s, g) => s + g.n, 0)) },
  );
  const mc: KVRow[] = [
    { label: "Tukey's multiple comparisons test", section: true, values: ['Mean Diff.', '95.00% CI of diff.', 'Below threshold?', 'Summary', 'Adjusted P Value'] },
    ...r.tukey.map((c) => ({
      label: `${names[c.a]} vs. ${names[c.b]}`,
      values: [fmt(c.diff), `${fmt(c.ciLow)} to ${fmt(c.ciHigh)}`, sig(c.p), pStars(c.p), formatP(c.p)],
    })),
    { label: 'Test details', section: true, values: ['Mean 1', 'Mean 2', 'Mean Diff.', 'SE of diff.', 'q, DF'] },
    ...r.tukey.map((c) => ({
      label: `${names[c.a]} vs. ${names[c.b]}`,
      values: [fmt(r.groups[c.a].mean), fmt(r.groups[c.b].mean), fmt(c.diff), fmt(c.se), `${fmt(c.q)}, ${r.within.df}`],
    })),
  ];
  return {
    tabs: [
      { name: 'ANOVA results', rows: main, columns: ['', '', '', '', ''] },
      { name: 'Multiple comparisons', rows: mc, columns: ['', '', '', '', ''] },
    ],
    comparisons: r.tukey.map((c) => ({ a: idx[c.a], b: idx[c.b], p: c.p })),
    summary:
      r.p < 0.05
        ? `The means differ significantly (one-way ANOVA, P ${formatP(r.p).startsWith('<') ? formatP(r.p) : '= ' + formatP(r.p)}). ${r.tukey.filter((c) => c.p < 0.05).length} of ${r.tukey.length} pairs differ by Tukey's test.`
        : `No significant difference among the means (one-way ANOVA, P = ${formatP(r.p)}).`,
  };
}

function linreg(t: DataTable, idx: number[]): AnalysisOutput {
  const fits: NonNullable<AnalysisOutput['fits']> = [];
  const results = idx.map((i) => {
    const pts: [number, number][] = [];
    t.datasets[i].values.forEach((row, r) => {
      const x = t.x[r];
      if (x === null || x === undefined) return;
      for (const y of row) if (y !== null && Number.isFinite(y)) pts.push([x, y]);
    });
    const fit = linearRegression(pts);
    fits.push({ datasetIndex: i, fit });
    return fit;
  });
  const row = (lbl: string, f: (r: LinearRegressionResult) => string): KVRow => ({ label: lbl, values: results.map(f) });
  return {
    tabs: [
      {
        name: 'Table of results',
        columns: idx.map((i) => label(t, i)),
        rows: [
          { label: 'Best-fit values', section: true },
          row('Slope', (r) => `${fmt(r.slope)} ± ${fmt(r.slopeSE)}`),
          row('Y-intercept', (r) => `${fmt(r.intercept)} ± ${fmt(r.interceptSE)}`),
          row('X-intercept', (r) => fmt(r.xIntercept)),
          row('1/slope', (r) => fmt(1 / r.slope)),
          { label: '95% Confidence Intervals', section: true },
          row('Slope', (r) => `${fmt(r.slopeCI[0])} to ${fmt(r.slopeCI[1])}`),
          row('Y-intercept', (r) => `${fmt(r.interceptCI[0])} to ${fmt(r.interceptCI[1])}`),
          { label: 'Goodness of Fit', section: true },
          row('R squared', (r) => fmt(r.rSquared)),
          row('Sy.x', (r) => fmt(r.syx)),
          { label: 'Is slope significantly non-zero?', section: true },
          row('F', (r) => fmt(r.F)),
          row('DFn, DFd', (r) => `${r.dfn}, ${r.dfd}`),
          row('P value', (r) => formatP(r.p)),
          row('Deviation from zero?', (r) => (r.p < 0.05 ? 'Significant' : 'Not significant')),
          { label: 'Equation', section: true },
          row('', (r) => `Y = ${fmt(r.slope)}*X ${r.intercept < 0 ? '−' : '+'} ${fmt(Math.abs(r.intercept))}`),
          { label: 'Data', section: true },
          row('Number of X values', () => String(t.x.filter((v) => v !== null).length)),
          row('Total number of values', (r) => String(r.n)),
        ],
      },
    ],
    fits,
    curves: fits.map((f) => ({ datasetIndex: f.datasetIndex, f: (x: number) => f.fit.intercept + f.fit.slope * x })),
  };
}
