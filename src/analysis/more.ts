/** Rank tests, normality, correlation, area under curve, curve fitting and interpolation. */
import { compareModels, fitGlobal } from '../stats/globalFit';
import type { Analysis, DataTable } from '../model/types';
import { flatValues } from '../model/factory';
import { runsTest } from '../stats/runs';
import { rankBiserialU, rankBiserialW } from '../stats/effectSize';
import { profileCIs } from '../stats/profile';
import { describe } from '../stats/descriptive';
import { fmt, formatP, pStars } from '../stats/format';
import { friedman, kruskalWallis, mannWhitney, wilcoxon } from '../stats/nonparametric';
import { andersonDarling, dagostinoPearson, kolmogorovSmirnov, shapiroWilk, type NormalityTest } from '../stats/normality';
import { kendall, pearson, spearman, type CorrelationResult } from '../stats/correlation';
import { areaUnderCurve } from '../stats/auc';
import { fitBand, fitWith, interpolateX, model, type FitResult, type Model } from '../stats/nonlinear';
import { compileEquation } from '../stats/expr';
import { robustFit, routFit } from '../stats/robust';
import { label, pEq, pIs, sig, type AnalysisOutput, type Curve, type CurveSpec, type KVRow } from './output';

// ---------- Normality ----------

export function normality(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const logs = !!a.options.logValues;
  const data = idx.map((i) => {
    const v = flatValues(t.datasets[i]).filter((x): x is number => x !== null && Number.isFinite(x));
    if (logs && v.some((x) => x <= 0)) throw new Error(`Lognormality tests need values above zero, and ${label(t, i)} has zero or negative values.`);
    return logs ? v.map(Math.log) : v;
  });
  const tests: { name: string; run: (x: number[]) => NormalityTest; stat: string }[] = [
    { name: "D'Agostino & Pearson test", run: dagostinoPearson, stat: 'K2' },
    { name: 'Anderson-Darling test', run: andersonDarling, stat: 'A2*' },
    { name: 'Shapiro-Wilk test', run: shapiroWilk, stat: 'W' },
    { name: 'Kolmogorov-Smirnov test', run: kolmogorovSmirnov, stat: 'KS distance' },
  ];
  const rows: KVRow[] = [];
  let passedAll = true;
  for (const test of tests) {
    const res = data.map((x) => {
      try {
        return test.run(x);
      } catch {
        return null;
      }
    });
    rows.push(
      { label: test.name, section: true },
      { label: test.stat, values: res.map((r) => (r ? fmt(r.stat) : 'N too small')) },
      { label: 'P value', values: res.map((r) => (r ? (r.pAbove ? `>${r.pAbove.toFixed(4)}` : formatP(r.p)) : '')) },
      { label: `Passed ${logs ? 'lognormality' : 'normality'} test (alpha=0.05)?`, values: res.map((r) => (r ? (r.pAbove || r.p >= 0.05 ? 'Yes' : 'No') : '')) },
      { label: 'P value summary', values: res.map((r) => (r ? (r.pAbove ? 'ns' : pStars(r.p)) : '')) },
    );
    res.forEach((r) => r && !r.pAbove && r.p < 0.05 && (passedAll = false));
  }
  rows.push({ label: 'Number of values', values: data.map((x) => String(x.length)) });
  return {
    tabs: [{ name: logs ? 'Lognormality tests' : 'Normality tests', columns: idx.map((i) => label(t, i)), rows }],
    summary: passedAll
      ? `Every data set passed every ${logs ? 'lognormality' : 'normality'} test that could run (alpha = 0.05).`
      : `At least one data set failed a ${logs ? 'lognormality' : 'normality'} test (alpha = 0.05). Consider a rank-based test${logs ? '' : ' or a log transform'}.`,
  };
}

// ---------- Rank tests ----------

export function nonparam(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length < 2) throw new Error('Choose at least two data sets.');
  const names = idx.map((i) => label(t, i));
  const cols = idx.map((i) => t.datasets[i].values.map((r) => r[0] ?? null));
  const paired = !!a.options.paired;
  if (idx.length === 2 && !paired) {
    const r = mannWhitney(flatValues(t.datasets[idx[0]]), flatValues(t.datasets[idx[1]]));
    const rows: KVRow[] = [
      { label: 'Table analyzed', value: t.name },
      { label: 'Column A', value: names[0] },
      { label: 'vs.', value: 'vs.' },
      { label: 'Column B', value: names[1] },
      { label: 'Mann-Whitney test', section: true },
      { label: 'P value', value: formatP(r.p) },
      { label: 'Exact or approximate P value?', value: r.exact ? 'Exact' : 'Approximate (normal, corrected for ties)' },
      { label: 'P value summary', value: pStars(r.p) },
      { label: 'Significantly different (P < 0.05)?', value: sig(r.p) },
      { label: 'One- or two-tailed P value?', value: 'Two-tailed' },
      { label: 'Sum of ranks in column A, B', value: `${fmt(r.sumRankA)}, ${fmt(r.sumRankB)}` },
      { label: 'Mann-Whitney U', value: fmt(r.U) },
      { label: 'Difference between medians', section: true },
      { label: `Median of ${names[0]}`, value: `n=${r.nA}, ${fmt(r.medianA)}` },
      { label: `Median of ${names[1]}`, value: `n=${r.nB}, ${fmt(r.medianB)}` },
      { label: 'Difference: Actual (B − A)', value: fmt(r.medianB - r.medianA) },
      { label: 'Difference: Hodges-Lehmann', value: fmt(r.hodgesLehmann) },
      { label: 'Effect size', section: true },
      {
        label: 'Rank-biserial correlation (positive when B tends to be larger)',
        value: fmt(rankBiserialU(r.sumRankA - (r.nA * (r.nA + 1)) / 2, r.nA, r.nB)),
      },
    ];
    return {
      tabs: [{ name: 'Mann-Whitney test', rows }],
      comparisons: [{ a: idx[0], b: idx[1], p: r.p }],
      summary: `${names[0]} and ${names[1]} ${r.p < 0.05 ? 'differ significantly' : 'do not differ significantly'} (Mann-Whitney test, ${pIs(r.p)}).`,
    };
  }
  if (idx.length === 2 && paired) {
    const r = wilcoxon(cols[0], cols[1]);
    const rows: KVRow[] = [
      { label: 'Table analyzed', value: t.name },
      { label: 'Column A', value: names[0] },
      { label: 'vs.', value: 'vs.' },
      { label: 'Column B', value: names[1] },
      { label: 'Wilcoxon matched-pairs signed rank test', section: true },
      { label: 'P value', value: formatP(r.p) },
      { label: 'Exact or approximate P value?', value: r.exact ? 'Exact' : 'Approximate (normal, corrected for ties)' },
      { label: 'P value summary', value: pStars(r.p) },
      { label: 'Significantly different (P < 0.05)?', value: sig(r.p) },
      { label: 'One- or two-tailed P value?', value: 'Two-tailed' },
      { label: 'Sum of positive, negative ranks', value: `${fmt(r.sumPositive)}, ${fmt(r.sumNegative)}` },
      { label: 'Sum of signed ranks (W)', value: fmt(r.W) },
      { label: 'Median of differences', section: true },
      { label: 'Median (B − A)', value: fmt(r.medianDiff) },
      {
        label: 'Matched-pairs rank-biserial correlation',
        value: r.sumPositive + Math.abs(r.sumNegative) > 0 ? fmt(rankBiserialW(r.sumPositive, Math.abs(r.sumNegative))) : '—',
      },
      { label: 'Number of pairs', value: String(r.nPairs + r.zeros) },
      { label: 'Number of pairs with a difference of zero (left out)', value: String(r.zeros) },
    ];
    return {
      tabs: [{ name: 'Wilcoxon test', rows }],
      comparisons: [{ a: idx[0], b: idx[1], p: r.p }],
      summary: `${names[1]} ${r.p < 0.05 ? 'differs significantly' : 'does not differ significantly'} from ${names[0]} (Wilcoxon matched-pairs signed rank test, ${pIs(r.p)}).`,
    };
  }
  const dunnRows = (dunn: { a: number; b: number; diff: number; p: number }[], diffLabel: string): KVRow[] => [
    { label: "Dunn's multiple comparisons test", section: true, values: [diffLabel, 'Significant?', 'Summary', 'Adjusted P Value'] },
    ...dunn.map((d) => ({ label: `${names[d.a]} vs. ${names[d.b]}`, values: [fmt(d.diff), sig(d.p), pStars(d.p), formatP(d.p)] })),
  ];
  if (!paired) {
    const r = kruskalWallis(idx.map((i) => flatValues(t.datasets[i])));
    const main: KVRow[] = [
      { label: 'Table analyzed', value: t.name },
      { label: 'Kruskal-Wallis test', section: true },
      { label: 'P value', value: formatP(r.p) },
      { label: 'Exact or approximate P value?', value: 'Approximate (chi-square, corrected for ties)' },
      { label: 'P value summary', value: pStars(r.p) },
      { label: 'Do the medians vary significantly (P < 0.05)?', value: sig(r.p) },
      { label: 'Number of groups', value: String(idx.length) },
      { label: 'Kruskal-Wallis statistic', value: fmt(r.H) },
      { label: 'Data summary', section: true },
      { label: 'Number of values (total)', value: String(r.groups.reduce((s, g) => s + g.n, 0)) },
      ...r.groups.map((g, i) => ({ label: `Median of ${names[i]}`, value: `n=${g.n}, ${fmt(g.median)}, mean rank ${fmt(g.meanRank)}` })),
    ];
    return {
      tabs: [
        { name: 'Kruskal-Wallis test', rows: main },
        { name: 'Multiple comparisons', rows: dunnRows(r.dunn, 'Mean rank diff.'), columns: ['', '', '', ''] },
      ],
      comparisons: r.dunn.map((d) => ({ a: idx[d.a], b: idx[d.b], p: d.p })),
      summary:
        r.p < 0.05
          ? `The medians differ significantly (Kruskal-Wallis test, ${pIs(r.p)}). ${r.dunn.filter((d) => d.p < 0.05).length} of ${r.dunn.length} pairs differ by Dunn's test.`
          : `No significant difference among the medians (Kruskal-Wallis test, ${pIs(r.p)}).`,
    };
  }
  const r = friedman(cols);
  const main: KVRow[] = [
    { label: 'Table analyzed', value: t.name },
    { label: 'Friedman test', section: true },
    { label: 'P value', value: formatP(r.p) },
    { label: 'Exact or approximate P value?', value: 'Approximate (chi-square, corrected for ties)' },
    { label: 'P value summary', value: pStars(r.p) },
    { label: 'Are the medians significantly different (P < 0.05)?', value: sig(r.p) },
    { label: 'Number of treatments (columns)', value: String(idx.length) },
    { label: 'Number of rows (complete)', value: String(r.nRows) },
    { label: 'Friedman statistic', value: fmt(r.Q) },
    { label: 'Data summary', section: true },
    ...r.rankSums.map((s, i) => ({ label: `Sum of ranks, ${names[i]}`, value: fmt(s) })),
  ];
  return {
    tabs: [
      { name: 'Friedman test', rows: main },
      { name: 'Multiple comparisons', rows: dunnRows(r.dunn, 'Rank sum diff.'), columns: ['', '', '', ''] },
    ],
    comparisons: r.dunn.map((d) => ({ a: idx[d.a], b: idx[d.b], p: d.p })),
    summary: `The medians ${r.p < 0.05 ? 'differ significantly' : 'do not differ significantly'} (Friedman test, ${pIs(r.p)}).`,
  };
}

// ---------- XY helpers ----------

/** Every (X, Y) point of a data set, one per replicate. */
export function xyPoints(t: DataTable, i: number, logX = false): [number, number][] {
  const pts: [number, number][] = [];
  t.datasets[i].values.forEach((row, r) => {
    const x0 = t.x[r];
    if (x0 === null || x0 === undefined) return;
    if (logX && x0 <= 0) return;
    const x = logX ? Math.log10(x0) : x0;
    for (const y of row) if (y !== null && Number.isFinite(y)) pts.push([x, y]);
  });
  return pts;
}

// ---------- Correlation ----------

export function correlation(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const kind = a.options.corrKind ?? 'pearson';
  const fn = kind === 'spearman' ? spearman : kind === 'kendall' ? kendall : pearson;
  const rName = kind === 'spearman' ? 'Spearman r' : kind === 'kendall' ? "Kendall's tau-b" : 'Pearson r';
  const row = (lbl: string, rs: CorrelationResult[], f: (r: CorrelationResult) => string): KVRow => ({ label: lbl, values: rs.map(f) });
  const block = (rs: CorrelationResult[]): KVRow[] => [
    { label: rName, section: true },
    row(kind === 'kendall' ? 'tau' : 'r', rs, (r) => fmt(r.r)),
    ...(kind === 'kendall' ? [] : [row('95% confidence interval', rs, (r) => (Number.isFinite(r.ciLow) ? `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}` : '—'))]),
    ...(kind === 'pearson' ? [row('R squared', rs, (r) => fmt(r.rSquared))] : []),
    { label: 'P value', section: true },
    row('P (two-tailed)', rs, (r) => formatP(r.p)),
    row('P value summary', rs, (r) => pStars(r.p)),
    row('Significant? (alpha = 0.05)', rs, (r) => sig(r.p)),
    { label: 'Data', section: true },
    row('Number of XY Pairs', rs, (r) => String(r.n)),
  ];
  if (t.kind === 'xy') {
    const rs = idx.map((i) => {
      const pts = xyPoints(t, i);
      return fn(
        pts.map((p) => p[0]),
        pts.map((p) => p[1]),
      );
    });
    return {
      tabs: [{ name: 'Correlation', columns: idx.map((i) => `${t.xTitle || 'X'} vs. ${label(t, i)}`), rows: block(rs) }],
      summary:
        rs.length === 1
          ? `${rName} = ${fmt(rs[0].r)} (${pIs(rs[0].p)}), ${rs[0].p < 0.05 ? 'a significant' : 'not a significant'} correlation.`
          : undefined,
    };
  }
  // Column and multiple-variable tables: every pair of columns, matched by row.
  if (idx.length < 2) throw new Error('Choose at least two columns to correlate.');
  const cols = idx.map((i) => t.datasets[i].values.map((r) => r[0] ?? null));
  const pairs: { a: number; b: number; r: CorrelationResult }[] = [];
  for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) pairs.push({ a: i, b: j, r: fn(cols[i], cols[j]) });
  const names = idx.map((i) => label(t, i));
  const matrix: KVRow[] = names.map((n, i) => ({
    label: n,
    values: names.map((_, j) => (i === j ? '1.000' : fmt(pairs.find((p) => (p.a === i && p.b === j) || (p.a === j && p.b === i))!.r.r))),
  }));
  const pm: KVRow[] = names.map((n, i) => ({
    label: n,
    values: names.map((_, j) => (i === j ? '' : formatP(pairs.find((p) => (p.a === i && p.b === j) || (p.a === j && p.b === i))!.r.p))),
  }));
  return {
    tabs: [
      { name: `${rName}`, columns: names, rows: matrix },
      { name: 'P values', columns: names, rows: pm },
      { name: 'Each pair', columns: pairs.map((p) => `${names[p.a]} vs. ${names[p.b]}`), rows: block(pairs.map((p) => p.r)) },
    ],
  };
}

// ---------- Area under curve ----------

export function auc(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const baseline = a.options.baseline ?? 0;
  const results = idx.map((i) => {
    const pts: { x: number; mean: number; sd: number; n: number }[] = [];
    t.datasets[i].values.forEach((row, r) => {
      const x = t.x[r];
      if (x === null || x === undefined) return;
      const d = describe(row);
      if (d.n) pts.push({ x, mean: d.mean, sd: d.n > 1 ? d.sd : 0, n: d.n });
    });
    pts.sort((p, q) => p.x - q.x);
    return areaUnderCurve(pts, baseline);
  });
  const row = (lbl: string, f: (r: (typeof results)[number]) => string): KVRow => ({ label: lbl, values: results.map(f) });
  const rows: KVRow[] = [
    row('Baseline', (r) => fmt(r.baseline)),
    { label: 'Area under curve', section: true },
    row('Total Area', (r) => fmt(r.totalArea)),
    row('Std. Error', (r) => (r.df > 0 ? fmt(r.se) : '—')),
    row('95% Confidence Interval', (r) => (r.df > 0 ? `${fmt(r.ciLow)} to ${fmt(r.ciHigh)}` : '—')),
    { label: 'Peaks above baseline', section: true },
    row('Total Peak Area', (r) => fmt(r.totalPeakArea)),
    row('Number of Peaks', (r) => String(r.peaks.length)),
  ];
  const peakRows: KVRow[] = [];
  results.forEach((r, k) => {
    peakRows.push({ label: label(t, idx[k]), section: true, values: ['First X', 'Last X', 'Peak X', 'Peak Y', 'Area', 'Percent'] });
    r.peaks.forEach((p, j) =>
      peakRows.push({ label: `Peak ${j + 1}`, values: [fmt(p.startX), fmt(p.endX), fmt(p.peakX), fmt(p.peakY), fmt(p.area), `${fmt(p.percent)}%`] }),
    );
  });
  return {
    tabs: [
      { name: 'Area under curve', columns: idx.map((i) => label(t, i)), rows },
      { name: 'Peaks', rows: peakRows, columns: ['', '', '', '', '', ''] },
    ],
    summary: 'Areas use the trapezoid rule on the mean Y at each X. The standard error comes from the replicates.',
  };
}

// ---------- Nonlinear regression ----------

/** The equation to fit: a built-in model, or the user's own compiled from text. */
export function modelFor(a: Analysis): Model {
  if (a.options.model !== 'custom') return model(a.options.model ?? 'agonist4');
  const eq = compileEquation(a.options.customEq ?? '');
  const init = a.options.customInit ?? {};
  return {
    id: 'custom',
    name: 'User-defined equation',
    group: 'Your own',
    equation: `Y = ${eq.text}`,
    params: eq.params,
    f: eq.f,
    guess: () => eq.params.map((p) => (Number.isFinite(init[p]) ? init[p] : 1)),
  };
}

function modelSpec(m: Model, fit: FitResult, a: Analysis, withBand = true): CurveSpec {
  return {
    kind: 'model',
    model: m.id,
    customEq: m.id === 'custom' ? a.options.customEq : undefined,
    params: fit.params,
    cov: withBand && !fit.ambiguous ? fit.cov : null,
    df: fit.df,
    confidence: fit.confidence,
  };
}

function fitsFor(a: Analysis, t: DataTable, idx: number[]) {
  const m = modelFor(a);
  const logX = !!a.options.logX && !!m.logX;
  const fixedByName = a.options.fixedParams ?? {};
  const fixed = m.params.map((p) => (Number.isFinite(fixedByName[p]) ? fixedByName[p] : undefined));
  const weight = a.options.fitWeight ?? 'none';
  const method = a.options.fitMethod ?? 'ls';
  const Q = Math.min(10, Math.max(0.0001, a.options.routQ ?? 1)) / 100;
  const fits = idx.map((i) => {
    const all = xyPoints(t, i, logX);
    try {
      const xs = all.map((p) => p[0]);
      const ys = all.map((p) => p[1]);
      if (method === 'robust') return { i, fit: robustFit(m, xs, ys, { weight, fixed }).fit, pts: all, outliers: [] as [number, number][] };
      if (method === 'rout') {
        const r = routFit(m, xs, ys, Q, { weight, fixed });
        return { i, fit: r.fit, pts: r.kept.map((k) => all[k]), outliers: r.outliers.map((k) => all[k]) };
      }
      return { i, fit: fitWith(m, xs, ys, { weight, fixed }), pts: all, outliers: [] as [number, number][] };
    } catch (e) {
      return { i, error: e instanceof Error ? e.message : String(e), pts: all, outliers: [] as [number, number][] };
    }
  });
  return { m, logX, fits, method, Q };
}

function curveRows(
  m: ReturnType<typeof model>,
  fits: { fit?: FitResult; error?: string; pts?: [number, number][]; outliers?: [number, number][] }[],
  logX: boolean,
  method: 'ls' | 'robust' | 'rout' = 'ls',
  Q = 0.01,
): KVRow[] {
  const runs = fits.map((f) =>
    f.fit && f.pts ? runsTest([...f.pts].sort((a, b) => a[0] - b[0]).map(([x, y]) => y - m.f(x, f.fit!.params))) : null,
  );
  const ok = (f: { fit?: FitResult; error?: string }, g: (r: FitResult) => string) => (f.fit ? g(f.fit) : f.error ?? '');
  const derivedNames = fits.find((f) => f.fit)?.fit?.derived.map((d) => d.name) ?? [];
  // Profile-likelihood limits follow the sum-of-squares surface, so they can be asymmetric.
  const profiles = fits.map((f) => {
    if (!f.fit || !f.pts || f.fit.ambiguous || f.fit.df < 1) return null;
    try {
      return profileCIs(m.id, f.pts.map((p) => p[0]), f.pts.map((p) => p[1]), f.fit);
    } catch {
      return null;
    }
  });
  const lim = (v: number) => (Number.isFinite(v) ? fmt(v) : v > 0 ? 'infinity' : '−infinity');
  return [
    { label: m.name, section: true },
    { label: 'Best-fit values', section: true },
    ...m.params.map((p, j) => ({ label: p, values: fits.map((f) => ok(f, (r) => fmt(r.params[j]))) })),
    ...derivedNames.map((n, j) => ({ label: n, values: fits.map((f) => ok(f, (r) => fmt(r.derived[j].value))) })),
    { label: 'Std. Error', section: true },
    ...m.params.map((p, j) => ({ label: p, values: fits.map((f) => ok(f, (r) => (r.fixed[j] ? 'Constant' : fmt(r.se[j])))) })),
    { label: '95% CI (symmetrical)', section: true },
    ...m.params.map((p, j) => ({ label: p, values: fits.map((f) => ok(f, (r) => (r.fixed[j] ? 'Constant' : `${fmt(r.ci[j][0])} to ${fmt(r.ci[j][1])}`))) })),
    ...derivedNames.map((n, j) => ({
      label: n,
      values: fits.map((f) => ok(f, (r) => (r.derived[j].ci ? `${fmt(r.derived[j].ci![0])} to ${fmt(r.derived[j].ci![1])}` : '—'))),
    })),
    { label: '95% CI (profile likelihood)', section: true },
    ...m.params.map((p, j) => ({
      label: p,
      values: fits.map((f, i) => ok(f, (r) => (r.fixed[j] ? 'Constant' : profiles[i] ? `${lim(profiles[i]![j][0])} to ${lim(profiles[i]![j][1])}` : '—'))),
    })),
    { label: 'Goodness of Fit', section: true },
    { label: 'Degrees of Freedom', values: fits.map((f) => ok(f, (r) => String(r.df))) },
    { label: 'R squared', values: fits.map((f) => ok(f, (r) => fmt(r.rSquared))) },
    { label: fits.some((f) => f.fit && f.fit.weight !== 'none') ? 'Weighted Sum of Squares' : 'Sum of Squares', values: fits.map((f) => ok(f, (r) => fmt(r.ss))) },
    { label: 'Sy.x', values: fits.map((f) => ok(f, (r) => fmt(r.syx))) },
    { label: 'Fit status', values: fits.map((f) => ok(f, (r) => (r.ambiguous ? 'Ambiguous' : r.converged ? 'Converged' : 'Did not converge'))) },
    { label: 'Runs test', section: true },
    { label: 'Points above / below the curve', values: runs.map((r) => (r ? `${r.above} / ${r.below}` : '')) },
    { label: 'Number of runs', values: runs.map((r) => (r ? String(r.runs) : '')) },
    { label: 'P value (exact, too few runs)', values: runs.map((r) => (r ? formatP(r.p) : '')) },
    { label: 'Deviation from model', values: runs.map((r) => (r ? (r.p < 0.05 ? 'Significant' : 'Not significant') : '')) },
    { label: 'Data', section: true },
    { label: 'X values', values: fits.map(() => (logX ? 'log10 of the entered X' : 'As entered')) },
    { label: 'Weighting', values: fits.map((f) => ok(f, (r) => (r.weight === 'y' ? '1/Y' : r.weight === 'y2' ? '1/Y²' : 'None (ordinary least squares)'))) },
    {
      label: 'Fitting method',
      values: fits.map(() =>
        method === 'robust'
          ? 'Robust (Lorentzian); SEs and CIs are approximate'
          : method === 'rout'
            ? `Least squares after removing outliers (ROUT, Q = ${fmt(100 * Q)}%)`
            : 'Least squares',
      ),
    },
    ...(method === 'rout' ? [{ label: 'Outliers removed', values: fits.map((f) => String(f.outliers?.length ?? 0)) }] : []),
    ...(m.id === 'custom' ? [{ label: 'Equation', values: fits.map(() => m.equation) }] : []),
    { label: 'Number of points analyzed', values: fits.map((f) => ok(f, (r) => String(r.n))) },
  ];
}

export function nonlin(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const { m, logX, fits, method, Q } = fitsFor(a, t, idx);
  const curves: Curve[] = fits
    .filter((f) => f.fit)
    .map((f) => ({
      datasetIndex: f.i,
      f: (x: number) => m.f(x, f.fit!.params),
      band: f.fit!.ambiguous ? undefined : (x: number) => fitBand(f.fit!, x),
      spec: modelSpec(m, f.fit!, a),
      logX,
      label: `${m.name}, R² = ${f.fit!.rSquared.toFixed(3)}`,
    }));
  const first = fits.find((f) => f.fit)?.fit;
  const tabs: AnalysisOutput['tabs'] = [{ name: 'Table of results', columns: idx.map((i) => label(t, i)), rows: curveRows(m, fits, logX, method, Q) }];
  if (method === 'rout' && fits.some((f) => f.outliers.length)) {
    tabs.push({
      name: 'Outliers',
      columns: ['', ''],
      rows: fits.flatMap((f) =>
        f.outliers.length
          ? [{ label: label(t, f.i), section: true, values: ['X', 'Y'] }, ...f.outliers.map(([x, y], k) => ({ label: `Outlier ${k + 1}`, values: [fmt(x), fmt(y)] }))]
          : [],
      ),
    });
  }
  const cmp = a.options.compareFit;
  let cmpSummary = '';
  if (cmp && cmp !== 'none') {
    const ok = fits.filter((f) => f.fit);
    if (ok.length < 2) throw new Error('Comparing fits needs at least two data sets that can each be fitted.');
    const sets = ok.map((f) => ({ x: f.pts.map((p) => p[0]), y: f.pts.map((p) => p[1]) }));
    const init = ok.map((f) => f.fit!.params);
    const j = m.params.indexOf(cmp);
    if (cmp !== 'oneCurve' && j < 0) throw new Error(`${m.name} has no parameter called ${cmp}.`);
    const shared = m.params.map((_, k) => cmp === 'oneCurve' || k === j);
    const complex = fitGlobal(m, sets, m.params.map(() => false), init);
    const simple = fitGlobal(m, sets, shared, init);
    const c = compareModels(simple, complex);
    const nullH = cmp === 'oneCurve' ? 'One curve for all data sets' : `${cmp} is the same for all data sets`;
    const altH = cmp === 'oneCurve' ? 'A different curve for each data set' : `${cmp} differs between data sets`;
    const prefer = c.p < 0.05 ? altH : nullH;
    tabs.push({
      name: 'Comparison',
      columns: ['', ''],
      rows: [
        { label: 'Data sets compared', value: ok.map((f) => label(t, f.i)).join(', ') },
        { label: 'Null hypothesis', value: nullH },
        { label: 'Alternative hypothesis', value: altH },
        { label: 'Extra sum-of-squares F test', section: true },
        { label: 'F (DFn, DFd)', value: `${fmt(c.F)} (${c.dfn}, ${c.dfd})` },
        { label: 'P value', value: formatP(c.p) },
        { label: 'Conclusion (alpha = 0.05)', value: c.p < 0.05 ? 'Reject the null hypothesis' : 'Do not reject the null hypothesis' },
        { label: 'Preferred model', value: prefer },
        { label: "Akaike's information criterion (AICc)", section: true },
        { label: 'AICc, null hypothesis', value: fmt(c.aiccSimple) },
        { label: 'AICc, alternative hypothesis', value: fmt(c.aiccComplex) },
        { label: 'Difference (null − alternative)', value: fmt(c.deltaAicc) },
        { label: 'Probability the null hypothesis model is correct', value: `${fmt(100 * c.probSimple)}%` },
        { label: 'Probability the alternative model is correct', value: `${fmt(100 * (1 - c.probSimple))}%` },
        { label: 'Fits', section: true, values: ['Null hypothesis', 'Alternative hypothesis'] },
        { label: 'Sum of squares', values: [fmt(c.simpler.ss), fmt(c.complex.ss)] },
        { label: 'Degrees of freedom', values: [String(c.simpler.df), String(c.complex.df)] },
        { label: 'Parameters fitted', values: [String(c.simpler.k), String(c.complex.k)] },
        ...(cmp !== 'oneCurve' ? [{ label: `Shared ${cmp}`, values: [fmt(c.simpler.params[0][j]), ''] }] : []),
        { label: 'Method', value: 'Extra sum-of-squares F test and AICc (Motulsky and Christopoulos 2004)' },
        ...((a.options.fitWeight ?? 'none') !== 'none' || Object.keys(a.options.fixedParams ?? {}).length
          ? [{ label: 'Note', value: 'The comparison fits every parameter without weighting, whatever is set for the individual fits.' }]
          : []),
      ],
    });
    cmpSummary = ` Comparison: ${c.p < 0.05 ? altH : `${cmp === 'oneCurve' ? 'one curve for all data sets' : nullH} is adequate`} (extra sum-of-squares F test, ${pEq(c.p)}).`;
  }
  return {
    tabs,
    curves,
    summary: first
      ? `Fitted ${m.name}: ${m.equation}.${first.derived[0] ? ` ${first.derived[0].name} of ${label(t, fits.find((f) => f.fit)!.i)} = ${fmt(first.derived[0].value)}.` : ''}${cmpSummary}`
      : undefined,
  };
}

// ---------- Interpolate a standard curve ----------

export function interpolate(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  if (idx.length !== 1) throw new Error('Choose the one data set that holds the standards and unknowns.');
  const { m, logX, fits, method, Q } = fitsFor(a, t, idx);
  const f = fits[0];
  if (!f.fit) throw new Error(f.error ?? 'The standard curve could not be fitted.');
  const xs = f.pts.map((p) => p[0]);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  // Unknowns: rows with Y values but no X.
  const unknown: KVRow[] = [];
  t.datasets[idx[0]].values.forEach((row, r) => {
    if (t.x[r] !== null && t.x[r] !== undefined) return;
    row.forEach((y, rep) => {
      if (y === null || !Number.isFinite(y)) return;
      const x = interpolateX(f.fit!, y, lo, hi);
      const shown = Number.isFinite(x) ? fmt(x) : 'Out of range';
      unknown.push({
        label: `Row ${r + 1}${row.length > 1 ? `, replicate ${rep + 1}` : ''}`,
        values: logX ? [fmt(y), shown, Number.isFinite(x) ? fmt(10 ** x) : ''] : [fmt(y), shown],
      });
    });
  });
  if (!unknown.length) throw new Error('Enter unknowns as Y values on rows with an empty X cell, below the standards.');
  return {
    tabs: [
      {
        name: 'Interpolated X values',
        columns: logX ? ['Y', 'log X', 'X'] : ['Y', 'X'],
        rows: [{ label: 'Unknowns', section: true, values: logX ? ['Y', 'Interpolated log X', 'Interpolated X'] : ['Y', 'Interpolated X'] }, ...unknown],
      },
      { name: 'Standard curve', columns: [label(t, idx[0])], rows: curveRows(m, [f], logX, method, Q) },
    ],
    curves: [{ datasetIndex: idx[0], f: (x: number) => m.f(x, f.fit!.params), spec: modelSpec(m, f.fit!, a, false), logX }],
    summary: `Interpolated ${unknown.length} unknown${unknown.length > 1 ? 's' : ''} from a ${m.name.toLowerCase()} standard curve. Values outside the standards' range are not extrapolated.`,
  };
}
