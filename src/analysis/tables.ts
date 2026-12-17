/** Analyses for Grouped, Survival, Contingency, Parts of whole and Nested tables. */
import type { Analysis, DataTable } from '../model/types';
import { fmt, fmtDf, formatP, pStars } from '../stats/format';
import { twoWayAnova } from '../stats/anova2';
import { multipleTTests } from '../stats/multiple';
import { compareSurvival, hazardRatio, kaplanMeier, logrankTrend, survivalAt, type Subject } from '../stats/survival';
import { chiSquare, diagnostic, fisherExact, mcnemar, riskMeasures, trendChi } from '../stats/contingency';
import { clopperPearson } from '../stats/columnExtras';
import { mannWhitney } from '../stats/nonparametric';
import { holmSidak, twoStageBKY } from '../stats/multiple';
import { nestedAnova, type NestedSubject } from '../stats/nested';
import { label, pEq, pIs, sig, type AnalysisOutput, type KVRow } from './output';

const num = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);

export function rowLabel(t: DataTable, r: number): string {
  return t.rowTitles?.[r] || `Row ${r + 1}`;
}

/** Rows that hold any value in the chosen data sets. */
export function usedRowIndexes(t: DataTable, idx: number[]): number[] {
  const n = Math.max(0, ...idx.map((i) => t.datasets[i].values.length));
  const out: number[] = [];
  for (let r = 0; r < n; r++) if (idx.some((i) => t.datasets[i].values[r]?.some(num))) out.push(r);
  return out;
}

// ---------- Grouped: two-way ANOVA ----------

export function anova2(t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error('Choose at least two data sets (columns).');
  const rows = usedRowIndexes(t, idx);
  if (rows.length < 2) throw new Error('Two-way ANOVA needs at least two rows with data.');
  const cells = rows.map((r) => idx.map((i) => (t.datasets[i].values[r] ?? []).filter(num)));
  const res = twoWayAnova(cells);
  const total = res.ssTotal;
  const main: KVRow[] = [
    { label: 'Table analyzed', value: t.name },
    { label: 'Two-way ANOVA', value: 'Ordinary' },
    { label: 'Source of Variation', section: true, values: ['% of total variation', 'P value', 'P value summary', 'Significant?'] },
    ...res.terms
      .filter((x) => x.name !== 'Residual')
      .map((x) => ({ label: x.name, values: [fmt(x.pctTotal), formatP(x.p), pStars(x.p), sig(x.p)] })),
    { label: 'ANOVA table', section: true, values: ['SS', 'DF', 'MS', 'F (DFn, DFd)', 'P value'] },
    ...res.terms.map((x) => ({
      label: x.name,
      values: [fmt(x.ss), String(x.df), fmt(x.ms), x.name === 'Residual' ? '' : `F (${x.df}, ${res.dfResidual}) = ${fmt(x.F)}`, x.name === 'Residual' ? '' : pEq(x.p)],
    })),
    { label: 'Total', values: [fmt(total), String(res.terms.reduce((s, x) => s + x.df, 0)), '', '', ''] },
    { label: 'Data summary', section: true },
    { label: 'Number of columns (Column Factor)', value: String(idx.length) },
    { label: 'Number of rows (Row Factor)', value: String(rows.length) },
    { label: 'Number of values', value: String(cells.flat(2).length) },
  ];
  if (!res.interactionTested) main.splice(2, 0, { label: 'Note', value: 'With one value per cell, the interaction cannot be tested, so the model has no interaction term.' });
  const mc: KVRow[] = [
    {
      label: `${res.method}'s multiple comparisons test`,
      section: true,
      values: res.method === 'Šídák' ? ['Mean Diff.', '95.00% CI of diff.', 'Below threshold?', 'Summary', 'Adjusted P Value'] : ['Mean Diff.', 'q', 'Below threshold?', 'Summary', 'Adjusted P Value'],
    },
    ...res.comparisons.map((c) => ({
      label: `${rowLabel(t, rows[c.row])}: ${label(t, idx[c.a])} vs. ${label(t, idx[c.b])}`,
      values: [fmt(c.diff), res.method === 'Šídák' ? `${fmt(c.ciLow)} to ${fmt(c.ciHigh)}` : fmt(c.stat), sig(c.p), pStars(c.p), formatP(c.p)],
    })),
    { label: 'Cell means', section: true, values: idx.map((i) => label(t, i)).concat(Array(Math.max(0, 5 - idx.length)).fill('')) },
    ...rows.map((r, k) => ({ label: rowLabel(t, r), values: res.cellMeans[k].map((m, j) => `${fmt(m)} (n=${res.cellN[k][j]})`).concat(Array(Math.max(0, 5 - idx.length)).fill('')) })),
  ];
  const inter = res.terms.find((x) => x.name === 'Interaction');
  const rowT = res.terms.find((x) => x.name === 'Row Factor')!;
  const colT = res.terms.find((x) => x.name === 'Column Factor')!;
  return {
    tabs: [
      { name: 'ANOVA results', rows: main, columns: ['', '', '', '', ''] },
      { name: 'Multiple comparisons', rows: mc, columns: ['', '', '', '', ''] },
    ],
    summary: `${inter ? `Interaction ${pIs(inter.p)}. ` : ''}Row factor ${pIs(rowT.p)}. Column factor ${pIs(colT.p)}. Columns are compared within each row by ${res.method}'s test.`,
  };
}

// ---------- Grouped: multiple t tests ----------

export function multiT(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 2) throw new Error('Choose exactly two data sets (columns) to compare in each row.');
  const rows = usedRowIndexes(t, idx).filter((r) => idx.every((i) => (t.datasets[i].values[r] ?? []).filter(num).length >= 2));
  if (!rows.length) throw new Error('Each row needs at least two values in both columns.');
  const pairs = rows.map((r) => [(t.datasets[idx[0]].values[r] ?? []).filter(num), (t.datasets[idx[1]].values[r] ?? []).filter(num)] as [number[], number[]]);
  const fdr = (a.options.correction ?? 'holm-sidak') === 'fdr';
  if (a.options.multiNonparam) return multiMW(t, rows, pairs, idx, fdr);
  const res = multipleTTests(pairs, { welch: a.options.tKind === 'welch', correction: fdr ? 'fdr' : 'holm-sidak', Q: 0.01 });
  const A = label(t, idx[0]);
  const B = label(t, idx[1]);
  const rowsOut: KVRow[] = [
    {
      label: fdr ? 'Two-stage step-up (Benjamini, Krieger, Yekutieli), Q = 1%' : 'Holm-Šídák method, alpha = 0.05',
      section: true,
      values: [fdr ? 'Discovery?' : 'Significant?', 'P value', `Mean of ${A}`, `Mean of ${B}`, 'Difference', 't ratio', 'df', fdr ? 'q value' : 'Adjusted P Value'],
    },
    ...res.map((x) => ({
      label: rowLabel(t, rows[x.row]),
      values: [x.significant ? 'Yes' : 'No', formatP(x.p), fmt(x.meanA), fmt(x.meanB), fmt(x.diff), fmt(Math.abs(x.t)), fmtDf(x.df), formatP(x.adjusted)],
    })),
  ];
  const n = res.filter((x) => x.significant).length;
  return {
    tabs: [{ name: 'Multiple t tests', rows: rowsOut, columns: Array(8).fill('') }],
    summary: `${n} of ${res.length} rows ${fdr ? 'are discoveries' : 'differ significantly'} (${a.options.tKind === 'welch' ? "Welch's" : 'unpaired'} t tests, ${fdr ? 'false discovery rate 1%' : 'Holm-Šídák, alpha 0.05'}).`,
  };
}

/** Multiple Mann-Whitney tests, one per row, with the same Holm-Šídák or FDR control as the t tests. */
function multiMW(t: DataTable, rows: number[], pairs: [number[], number[]][], idx: number[], fdr: boolean): AnalysisOutput {
  const tests = pairs.map(([x, y]) => mannWhitney(x, y));
  const ps = tests.map((r) => r.p);
  const adj = fdr ? twoStageBKY(ps, 0.01) : null;
  const hs = fdr ? null : holmSidak(ps);
  const A = label(t, idx[0]);
  const B = label(t, idx[1]);
  const rowsOut: KVRow[] = [
    {
      label: fdr ? 'Two-stage step-up (Benjamini, Krieger, Yekutieli), Q = 1%' : 'Holm-Šídák method, alpha = 0.05',
      section: true,
      values: [fdr ? 'Discovery?' : 'Significant?', 'P value', `Median of ${A}`, `Median of ${B}`, `Difference (${B} − ${A}), Hodges-Lehmann`, 'U', 'Exact?', fdr ? 'q value' : 'Adjusted P Value'],
    },
    ...tests.map((r, k) => {
      const signif = fdr ? adj!.discovery[k] : hs![k] < 0.05;
      return {
        label: rowLabel(t, rows[k]),
        values: [signif ? 'Yes' : 'No', formatP(r.p), fmt(r.medianA), fmt(r.medianB), fmt(r.hodgesLehmann), fmt(r.U), r.exact ? 'Exact' : 'Estimate', formatP(fdr ? adj!.q[k] : hs![k])],
      };
    }),
  ];
  const n = tests.filter((_, k) => (fdr ? adj!.discovery[k] : hs![k] < 0.05)).length;
  return {
    tabs: [{ name: 'Multiple Mann-Whitney tests', rows: rowsOut, columns: Array(8).fill('') }],
    summary: `${n} of ${tests.length} rows ${fdr ? 'are discoveries' : 'differ significantly'} (Mann-Whitney tests, ${fdr ? 'false discovery rate 1%' : 'Holm-Šídák, alpha 0.05'}).`,
  };
}

// ---------- Survival ----------

export function survivalGroups(t: DataTable, idx: number[]): Subject[][] {
  return idx.map((i) => {
    const out: Subject[] = [];
    t.datasets[i].values.forEach((row, r) => {
      const v = row[0];
      const x = t.x[r];
      if (!num(v) || !num(x)) return;
      if (v !== 0 && v !== 1) throw new Error(`${label(t, i)} row ${r + 1} has ${v}. Survival tables use 1 for an event and 0 for censored.`);
      out.push({ time: x, event: v === 1 });
    });
    return out;
  });
}

export function survival(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const groups = survivalGroups(t, idx);
  if (groups.some((g) => !g.length)) throw new Error('Every chosen group needs at least one subject.');
  const names = idx.map((i) => label(t, i));
  const curves = groups.map(kaplanMeier);
  const rows: KVRow[] = [{ label: 'Table analyzed', value: t.name }];
  if (groups.length >= 2) {
    const lr = compareSurvival(groups);
    const gb = compareSurvival(groups, 'gehan');
    rows.push(
      { label: 'Log-rank (Mantel-Cox) test', section: true },
      { label: 'Chi square', value: fmt(lr.chi2) },
      { label: 'df', value: String(lr.df) },
      { label: 'P value', value: formatP(lr.p) },
      { label: 'P value summary', value: pStars(lr.p) },
      { label: 'Are the survival curves sig different?', value: sig(lr.p) },
      { label: 'Gehan-Breslow-Wilcoxon test', section: true },
      { label: 'Chi square', value: fmt(gb.chi2) },
      { label: 'df', value: String(gb.df) },
      { label: 'P value', value: formatP(gb.p) },
      { label: 'P value summary', value: pStars(gb.p) },
      { label: 'Are the survival curves sig different?', value: sig(gb.p) },
    );
    if (groups.length >= 3) {
      const tr = logrankTrend(groups);
      rows.push(
        { label: 'Log-rank test for trend', section: true },
        { label: 'Chi square', value: fmt(tr.chi2) },
        { label: 'df', value: '1' },
        { label: 'P value', value: formatP(tr.p) },
        { label: 'P value summary', value: pStars(tr.p) },
        { label: 'Sig. trend across groups, in column order?', value: sig(tr.p) },
      );
    }
    if (groups.length === 2) {
      const hr = hazardRatio(groups[0], groups[1]);
      rows.push(
        { label: `Hazard Ratio (${names[0]} / ${names[1]})`, section: true },
        { label: 'Ratio (Mantel-Haenszel)', value: fmt(hr.mantelHaenszel) },
        { label: '95% CI of ratio', value: `${fmt(hr.ciLow)} to ${fmt(hr.ciHigh)}` },
        { label: 'Ratio (logrank)', value: fmt(hr.logrank) },
        { label: '95% CI of ratio', value: `${fmt(hr.lrLow)} to ${fmt(hr.lrHigh)}` },
      );
    }
  }
  rows.push(
    { label: 'Median survival', section: true },
    ...curves.map((c, i) => ({ label: names[i], value: Number.isFinite(c.median) ? fmt(c.median) : 'Undefined' })),
    { label: 'Data summary', section: true },
    ...curves.map((c, i) => ({ label: names[i], value: `${c.n} subjects, ${c.events} events, ${c.n - c.events} censored` })),
  );
  const prop: KVRow[] = [];
  curves.forEach((c, i) => {
    prop.push({ label: names[i], section: true, values: ['Percent survival', 'Std. error', 'Number at risk', 'Events', 'Censored'] });
    prop.push({ label: '0', values: ['100', '0', String(c.n), '0', '0'] });
    c.steps.forEach((s) => prop.push({ label: fmt(s.time), values: [fmt(100 * s.survival), fmt(100 * s.se), String(s.atRisk), String(s.events), String(s.censored)] }));
  });
  const lr = groups.length >= 2 ? compareSurvival(groups) : null;
  const times = (a.options.survTimes ?? '')
    .split(/[,;\s]+/)
    .map((v) => Number(v))
    .filter((v, i, all) => Number.isFinite(v) && v >= 0 && all.indexOf(v) === i)
    .sort((x, y) => x - y);
  const atRows: KVRow[] = [];
  if (times.length) {
    curves.forEach((c, i) => {
      atRows.push({ label: names[i], section: true, values: ['Percent survival', 'Std. error', 'Lower 95% CI', 'Upper 95% CI', 'Number at risk'] });
      survivalAt(groups[i], c, times).forEach((r) =>
        atRows.push({
          label: fmt(r.time),
          values: Number.isFinite(r.survival)
            ? [fmt(100 * r.survival), fmt(100 * r.se), fmt(100 * r.ciLow), fmt(100 * r.ciHigh), String(r.atRisk)]
            : ['Beyond the last follow-up', '', '', '', '0'],
        }),
      );
    });
    atRows.push({ label: 'Method', section: true }, { label: 'Confidence interval', value: 'Log-log transform of the Greenwood SE (stays within 0 to 100%)' });
  }
  return {
    tabs: [
      { name: 'Curve comparison', rows },
      { name: 'Survival proportions', rows: prop, columns: ['', '', '', '', ''] },
      ...(times.length ? [{ name: 'Survival at chosen times', rows: atRows, columns: ['', '', '', '', ''] }] : []),
    ],
    summary: lr
      ? `The survival curves ${lr.p < 0.05 ? 'differ significantly' : 'do not differ significantly'} (log-rank test, ${pIs(lr.p)}).`
      : `Median survival ${Number.isFinite(curves[0].median) ? fmt(curves[0].median) : 'is undefined (more than half survived)'}.`,
  };
}

// ---------- Contingency ----------

export function contingency(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error('Choose at least two outcome columns.');
  const rows = usedRowIndexes(t, idx);
  if (rows.length < 2) throw new Error('A contingency table needs at least two rows of counts.');
  const table = rows.map((r) => idx.map((i) => t.datasets[i].values[r]?.[0] ?? 0));
  if (table.flat().some((v) => v < 0 || !Number.isInteger(v))) throw new Error('Contingency tables hold counts: whole numbers of zero or more.');
  const is2x2 = rows.length === 2 && idx.length === 2;
  const useFisher = is2x2 && (a.options.contTest ?? 'fisher') === 'fisher';
  const useMcNemar = is2x2 && a.options.contTest === 'mcnemar';
  const out: KVRow[] = [{ label: 'Table analyzed', value: t.name }];
  let p: number;
  if (useMcNemar) {
    const m = mcnemar(table);
    p = m.exactP;
    out.push(
      { label: "McNemar's test (paired)", section: true },
      { label: 'Discordant pairs', value: `${m.b} and ${m.c}` },
      { label: 'Chi-square (continuity corrected), df', value: `${fmt(m.chi2)}, 1` },
      { label: 'P value (chi-square)', value: formatP(m.p) },
      { label: 'P value (exact binomial)', value: formatP(m.exactP) },
      { label: 'P value summary', value: pStars(m.exactP) },
      { label: 'Statistically significant (P < 0.05)?', value: sig(m.exactP) },
    );
  } else if (useFisher) {
    p = fisherExact(table);
    out.push(
      { label: "Fisher's exact test", section: true },
      { label: 'P value', value: formatP(p) },
      { label: 'P value summary', value: pStars(p) },
      { label: 'One- or two-sided', value: 'Two-sided' },
      { label: 'Statistically significant (P < 0.05)?', value: sig(p) },
    );
  } else {
    const c = chiSquare(table, is2x2 && !!a.options.yates);
    p = c.p;
    out.push(
      { label: `Chi-square test${c.yates ? " with Yates' correction" : ''}`, section: true },
      { label: 'Chi-square, df', value: `${fmt(c.chi2)}, ${c.df}` },
      { label: 'P value', value: formatP(c.p) },
      { label: 'P value summary', value: pStars(c.p) },
      { label: 'Statistically significant (P < 0.05)?', value: sig(c.p) },
    );
    const small = c.expected.flat().filter((e) => e < 5).length;
    if (small) out.push({ label: 'Caution', value: `${small} cell${small > 1 ? 's have' : ' has'} an expected count under 5, so the chi-square approximation may be poor.${is2x2 ? " Use Fisher's exact test." : ''}` });
  }
  if (!is2x2 && idx.length === 2 && rows.length > 2) {
    const tr = trendChi(table);
    out.push(
      { label: 'Chi-square test for trend', section: true },
      { label: 'Chi-square, df', value: `${fmt(tr.chi2)}, 1` },
      { label: 'P value', value: formatP(tr.p) },
      { label: 'P value summary', value: pStars(tr.p) },
      { label: 'Is there a linear trend across rows?', value: sig(tr.p) },
      { label: 'Assumes', value: 'Rows are in order, scored 1, 2, 3 and so on (Cochran-Armitage)' },
    );
  }
  if (is2x2 && !useMcNemar) {
    const rm = riskMeasures(table);
    const out1 = label(t, idx[0]);
    out.push(
      { label: 'Effect size', section: true, values: ['Value', '95% CI'] },
      { label: `Relative risk (${out1})`, values: [fmt(rm.relativeRisk), `${fmt(rm.rrCI[0])} to ${fmt(rm.rrCI[1])}`] },
      { label: 'Odds ratio', values: [fmt(rm.oddsRatio), `${fmt(rm.orCI[0])} to ${fmt(rm.orCI[1])}`] },
      { label: 'Attributable risk (difference)', values: [fmt(rm.riskDifference), `${fmt(rm.rdCI[0])} to ${fmt(rm.rdCI[1])}`] },
      { label: 'Methods', values: ['Katz (relative risk), Woolf (odds ratio), Wald (difference)', ''] },
    );
    if (a.options.diagnostic) {
      const dg = diagnostic(table, (k, n) => clopperPearson(k, n));
      const pc = (x: { value: number; ci: [number, number] }) => [`${fmt(100 * x.value)}%`, `${fmt(100 * x.ci[0])}% to ${fmt(100 * x.ci[1])}%`];
      out.push(
        { label: 'Diagnostic test (rows: test +, test −; columns: disease, no disease)', section: true, values: ['Value', '95% CI (exact)'] },
        { label: 'Sensitivity', values: pc(dg.sensitivity) },
        { label: 'Specificity', values: pc(dg.specificity) },
        { label: 'Positive predictive value', values: pc(dg.ppv) },
        { label: 'Negative predictive value', values: pc(dg.npv) },
        { label: 'Likelihood ratio (positive)', values: [Number.isFinite(dg.lrPositive) ? fmt(dg.lrPositive) : '', ''] },
      );
    }
  }
  const totals: KVRow[] = [
    { label: '', section: true, values: [...idx.map((i) => label(t, i)), 'Total'] },
    ...rows.map((r, k) => ({ label: rowLabel(t, r), values: [...table[k].map(String), String(table[k].reduce((x, y) => x + y, 0))] })),
    { label: 'Total', values: [...idx.map((_, j) => String(table.reduce((s, row) => s + row[j], 0))), String(table.flat().reduce((x, y) => x + y, 0))] },
  ];
  const first = label(t, idx[0]);
  const props: KVRow[] = [
    { label: '', section: true, values: [`Fraction ${first}`, '95% CI (Clopper-Pearson)'] },
    ...rows.map((r, k) => {
      const n = table[k].reduce((x, y) => x + y, 0);
      const ci = n ? clopperPearson(table[k][0], n) : [NaN, NaN];
      return { label: rowLabel(t, r), values: n ? [fmt(table[k][0] / n), `${fmt(ci[0])} to ${fmt(ci[1])}`] : ['', ''] };
    }),
  ];
  return {
    tabs: [
      { name: 'Results', rows: out, columns: is2x2 && !useMcNemar ? ['', ''] : undefined },
      { name: 'Counts', rows: totals, columns: Array(idx.length + 1).fill('') },
      { name: 'Proportions', rows: props, columns: ['', ''] },
    ],
    summary: useMcNemar
      ? `The paired outcomes ${p < 0.05 ? 'differ significantly' : 'do not differ significantly'} (McNemar's test, exact ${pIs(p)}).`
      : `Outcome ${p < 0.05 ? 'depends significantly' : 'does not depend significantly'} on group (${useFisher ? "Fisher's exact test" : 'chi-square test'}, ${pIs(p)}).`,
  };
}

// ---------- Parts of whole ----------

export function fraction(t: DataTable, idx: number[]): AnalysisOutput {
  const rows = usedRowIndexes(t, idx);
  if (!rows.length) throw new Error('Enter values for the parts.');
  const vals = idx.map((i) => rows.map((r) => t.datasets[i].values[r]?.[0] ?? 0));
  const totals = vals.map((v) => v.reduce((a, b) => a + b, 0));
  const out: KVRow[] = [];
  idx.forEach((i, k) => {
    out.push({ label: label(t, i), section: true, values: ['Value', 'Fraction', 'Percent'] });
    rows.forEach((r, j) => out.push({ label: rowLabel(t, r), values: [fmt(vals[k][j]), fmt(vals[k][j] / totals[k]), `${fmt((100 * vals[k][j]) / totals[k])}%`] }));
    out.push({ label: 'Total', values: [fmt(totals[k]), '1', '100%'] });
  });
  return { tabs: [{ name: 'Fraction of total', rows: out, columns: ['', '', ''] }] };
}

// ---------- Nested ----------

export function nested(t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error('Choose at least two groups.');
  const subjects: NestedSubject[] = [];
  idx.forEach((i, g) => {
    for (let k = 0; k < t.replicates; k++) {
      const values = t.datasets[i].values.map((r) => r[k]).filter(num);
      if (values.length) subjects.push({ group: g, values });
    }
  });
  const r = nestedAnova(subjects);
  const names = idx.map((i) => label(t, i));
  const two = idx.length === 2;
  const rows: KVRow[] = [{ label: 'Table analyzed', value: t.name }];
  if (two) {
    const d = r.diffs[0];
    rows.push(
      { label: 'Nested t test', section: true },
      { label: 'P value', value: formatP(d.p) },
      { label: 'P value summary', value: pStars(d.p) },
      { label: 'Significantly different (P < 0.05)?', value: sig(d.p) },
      { label: 'One- or two-tailed P value?', value: 'Two-tailed' },
      { label: 't, df', value: `t=${fmt(Math.abs(d.t), 5)}, df=${r.dfd}` },
      { label: 'How big is the difference?', section: true },
      { label: `Mean of ${names[0]}`, value: fmt(r.groupMeans[0]) },
      { label: `Mean of ${names[1]}`, value: fmt(r.groupMeans[1]) },
      { label: 'Difference between means (B − A) ± SEM', value: `${fmt(d.diff)} ± ${fmt(d.se)}` },
      { label: '95% confidence interval', value: `${fmt(d.ciLow)} to ${fmt(d.ciHigh)}` },
    );
  } else {
    rows.push(
      { label: 'Nested one-way ANOVA', section: true },
      { label: 'F (DFn, DFd)', value: `F (${r.dfn}, ${r.dfd}) = ${fmt(r.F)}` },
      { label: 'P value', value: formatP(r.p) },
      { label: 'P value summary', value: pStars(r.p) },
      { label: 'Significant difference among means (P < 0.05)?', value: sig(r.p) },
      { label: `Difference from ${names[0]}`, section: true },
      ...r.diffs.map((d) => ({ label: names[d.group], value: `${fmt(d.diff)} (95% CI ${fmt(d.ciLow)} to ${fmt(d.ciHigh)}), ${pEq(d.p)}` })),
    );
  }
  rows.push(
    { label: 'Random effects', section: true },
    { label: 'Variance between subjects (subcolumns)', value: fmt(r.sigmaSubject2) },
    { label: 'Residual variance (within subjects)', value: fmt(r.sigmaResidual2) },
    { label: 'Intraclass correlation', value: fmt(r.icc) },
    { label: 'Data summary', section: true },
    { label: 'Number of groups', value: String(r.groups) },
    { label: 'Number of subjects (subcolumns)', value: String(r.subjects) },
    { label: 'Number of values', value: String(r.values) },
    { label: 'Method', value: 'Mixed model fitted by REML; df from the number of subjects' },
  );
  const p = two ? r.diffs[0].p : r.p;
  return {
    tabs: [{ name: two ? 'Nested t test' : 'Nested one-way ANOVA', rows }],
    comparisons: two ? [{ a: idx[0], b: idx[1], p }] : undefined,
    summary: `The group means ${p < 0.05 ? 'differ significantly' : 'do not differ significantly'} (${two ? 'nested t test' : 'nested one-way ANOVA'}, ${pIs(p)}), treating each subcolumn as one subject.`,
  };
}
