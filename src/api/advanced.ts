/**
 * Analyses offered only through the connector (API and MCP server), not in the app's Analyze
 * dialog: discriminant analysis, factor analysis, PLS regression, time series, reliability growth,
 * decision trees and conjoint analysis. Each takes named columns,
 * drops rows with a missing value in a column it uses, and answers in Markdown with the same
 * numbers as structured data. The statistics live in src/stats with their references.
 */
import { discriminant } from '../stats/discriminant';
import { factorAnalysis } from '../stats/factor';
import { pls } from '../stats/pls';
import { acf, acfLimits, arModel, decompose, ljungBox, pacf } from '../stats/timeseries';
import { crowAmsaa } from '../stats/reliability';
import { decisionTree, treeRules } from '../stats/tree';
import { choiceConjoint, ratingsConjoint, type Attribute, type ConjointResult } from '../stats/conjoint';
import { fmt, formatP } from '../stats/format';
import { SpecError } from './spec';

export const ADVANCED_METHODS = ['discriminant', 'factor', 'pls', 'time_series', 'reliability_growth', 'decision_tree', 'conjoint'] as const;
export type AdvancedMethod = (typeof ADVANCED_METHODS)[number];

export interface AdvancedOut {
  text: string;
  data: Record<string, unknown>;
}

type Cell = number | string | null;
interface Column {
  name: string;
  values: Cell[];
}

export const ADVANCED_SCHEMA = {
  type: 'object',
  properties: {
    method: {
      type: 'string',
      enum: [...ADVANCED_METHODS],
      description:
        'discriminant: linear discriminant analysis, predicting a group from several measurements. factor: exploratory factor analysis (maximum likelihood, varimax). pls: partial least squares regression of one or more responses on many correlated predictors. time_series: autocorrelation, Ljung-Box, seasonal decomposition and an AR forecast of one series in time order. reliability_growth: Crow-AMSAA (power-law NHPP) fit of cumulative failure times from a development test. decision_tree: a classification or regression tree (CART) with readable rules and cross-validated accuracy. conjoint: part-worths and attribute importance from rated profiles (ratings-based) or from choices among alternatives (choice-based, conditional logit).',
    },
    columns: {
      type: 'array',
      description: 'The data, one entry per column, all the same length (one value per row). Numbers, or text for a group column. Use null for a missing value.',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, values: { type: 'array', items: { type: ['number', 'string', 'null'] } } },
        required: ['name', 'values'],
      },
    },
    options: {
      type: 'object',
      description: 'Method options, all optional unless noted.',
      properties: {
        group: { type: 'string', description: 'discriminant (required): the column holding each row\'s group.' },
        variables: { type: 'array', items: { type: 'string' }, description: 'Columns to use as measurements (discriminant, factor) or predictors (pls). Default: every numeric column not used otherwise.' },
        responses: { type: 'array', items: { type: 'string' }, description: 'pls (required): the response columns.' },
        n_factors: { type: 'integer', description: 'factor: how many factors. Default: the number of correlation-matrix eigenvalues above 1.' },
        rotation: { type: 'string', enum: ['varimax', 'none'], description: 'factor: default varimax.' },
        n_components: { type: 'integer', description: 'pls: how many components. Default: the number with the highest leave-one-out Q².' },
        series: { type: 'string', description: 'time_series: the column holding the series, equally spaced, oldest first. Default: the first numeric column. reliability_growth: the column of cumulative test times at each failure.' },
        period: { type: 'integer', description: 'time_series: season length (12 for monthly data with a yearly cycle, 7 for daily with a weekly cycle). Gives the seasonal decomposition.' },
        ar_order: { type: 'integer', description: 'time_series: AR order p. Default: chosen by AIC from 0 to 10·log10(n) (at most 24).' },
        horizon: { type: 'integer', description: 'time_series: how many steps ahead to forecast. Default 12.' },
        lags: { type: 'integer', description: 'time_series: lags of the ACF and PACF. Default min(24, n/4).' },
        total_time: { type: 'number', description: 'reliability_growth: total test time when the test stopped at a set time (time truncated). Leave out when it stopped at the last failure.' },
        target_mtbf: { type: 'number', description: 'reliability_growth: an MTBF goal; the answer says when the fitted curve reaches it.' },
        response: { type: 'string', description: 'decision_tree (required): the outcome column; text gives a classification tree, numbers a regression tree. conjoint, ratings-based: the rating column.' },
        max_depth: { type: 'integer', description: 'decision_tree: deepest level of splits. Default 4.' },
        min_leaf: { type: 'integer', description: 'decision_tree: fewest rows in a leaf. Default 5.' },
        folds: { type: 'integer', description: 'decision_tree: cross-validation folds. Default 10.' },
        attributes: { type: 'array', items: { type: 'string' }, description: 'conjoint: the attribute columns. Default: every column not used otherwise. Text columns are levels; numeric columns (such as price) enter as a straight line unless listed in categorical.' },
        categorical: { type: 'array', items: { type: 'string' }, description: 'conjoint and decision_tree: numeric columns to treat as levels rather than numbers.' },
        choice_set: { type: 'string', description: 'conjoint, choice-based: the column that says which choice set (task) each row, one alternative, belongs to.' },
        chosen: { type: 'string', description: 'conjoint, choice-based: the column with 1 for the alternative picked in its set and 0 otherwise.' },
      },
    },
  },
  required: ['method', 'columns'],
} as const;

const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(' | ')} |`, `| ${head.map((_, i) => (i ? '---:' : '---')).join(' | ')} |`, ...rows.map((r) => `| ${r.map((c) => (typeof c === 'number' ? fmt(c) : c)).join(' | ')} |`)].join('\n');

const pct = (x: number) => `${fmt(100 * x)}%`;

function columnsOf(raw: unknown): Column[] {
  if (!Array.isArray(raw) || !raw.length) throw new SpecError('columns must be a non-empty array of { name, values }.');
  const cols = raw.map((c, i) => {
    if (!c || typeof c !== 'object') throw new SpecError(`columns[${i}] must be an object.`);
    const { name, values } = c as { name?: unknown; values?: unknown };
    if (typeof name !== 'string' || !name) throw new SpecError(`columns[${i}] needs a name.`);
    if (!Array.isArray(values)) throw new SpecError(`Column "${name}" needs a values array.`);
    return { name, values: values.map((v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'string' ? v : null)) };
  });
  const n = cols[0].values.length;
  for (const c of cols) if (c.values.length !== n) throw new SpecError(`Every column needs the same number of values: "${c.name}" has ${c.values.length}, "${cols[0].name}" has ${n}.`);
  return cols;
}

function pick(cols: Column[], name: string): Column {
  const c = cols.find((x) => x.name === name);
  if (!c) throw new SpecError(`There is no column named "${name}". Columns: ${cols.map((x) => x.name).join(', ')}.`);
  return c;
}

const isNumeric = (c: Column) => c.values.some((v) => typeof v === 'number') && c.values.every((v) => v === null || typeof v === 'number');

function numericVars(cols: Column[], given: unknown, exclude: string[]): Column[] {
  if (Array.isArray(given) && given.length) return given.map((g) => pick(cols, String(g)));
  return cols.filter((c) => !exclude.includes(c.name) && isNumeric(c));
}

/** Rows where every listed column has a usable value. */
function completeRows(cols: Column[], n: number): number[] {
  return Array.from({ length: n }, (_, i) => i).filter((i) => cols.every((c) => c.values[i] !== null && c.values[i] !== ''));
}

function num(c: Column, i: number): number {
  const v = c.values[i];
  if (typeof v !== 'number') throw new SpecError(`Column "${c.name}" must hold numbers (row ${i + 1} has "${String(v)}").`);
  return v;
}

const dropped = (n: number, kept: number) => (kept < n ? `\n\n${n - kept} of ${n} rows had a missing value and were left out.` : '');

export function runAdvanced(args: Record<string, unknown>): AdvancedOut {
  const method = args.method as AdvancedMethod;
  if (!ADVANCED_METHODS.includes(method)) throw new SpecError(`method must be one of ${ADVANCED_METHODS.join(', ')}.`);
  const cols = columnsOf(args.columns);
  const o = (args.options && typeof args.options === 'object' ? args.options : {}) as Record<string, unknown>;
  const n = cols[0].values.length;

  if (method === 'discriminant') {
    if (typeof o.group !== 'string') throw new SpecError('discriminant needs options.group: the column holding each row\'s group.');
    const gc = pick(cols, o.group);
    const vars = numericVars(cols, o.variables, [gc.name]);
    if (!vars.length) throw new SpecError('Give at least one numeric measurement column.');
    const rows = completeRows([gc, ...vars], n);
    const levels = [...new Set(rows.map((i) => String(gc.values[i])))];
    const X = rows.map((i) => vars.map((v) => num(v, i)));
    const g = rows.map((i) => levels.indexOf(String(gc.values[i])));
    const r = discriminant(X, g, levels, vars.map((v) => v.name));
    const nf = r.functions.length;
    const text = [
      `# Linear discriminant analysis of ${gc.name}`,
      `${pct(r.accuracy)} of rows are classified into their own group (${pct(r.looAccuracy)} by leave-one-out cross-validation, the honest estimate). Wilks' lambda = ${fmt(r.wilks.lambda)}, F(${fmt(r.wilks.df1)}, ${fmt(r.wilks.df2)}) = ${fmt(r.wilks.F)}, P ${pStr(r.wilks.p)}: the group means ${r.wilks.p < 0.05 ? 'differ' : 'do not differ significantly'} on these measurements.${dropped(n, rows.length)}`,
      '## Group means',
      table(['Group', 'n', ...r.vars], r.groups.map((gn, k) => [gn, String(r.n[k]), ...r.means[k]])),
      '## Canonical discriminant functions',
      table(['Function', 'Eigenvalue', '% of variance', 'Canonical R', 'Chi-square (this and later)', 'DF', 'P value'], r.functions.map((f, i) => [String(i + 1), f.eigenvalue, pct(f.proportion), f.canonicalR, f.chi2, String(f.df), formatP(f.p)])),
      '### Standardized coefficients',
      table(['Variable', ...r.functions.map((_, i) => `Function ${i + 1}`)], r.vars.map((v, j) => [v, ...r.functions.map((f) => f.standardized[j])])),
      '### Group centroids',
      table(['Group', ...Array.from({ length: nf }, (_, i) => `Function ${i + 1}`)], r.groups.map((gn, k) => [gn, ...r.centroids[k]])),
      '## Classification functions (Fisher)',
      'Score each row with every group\'s function and assign it to the group with the highest score. The constants include the log of each group\'s prior (its share of the rows).',
      table(['', ...r.groups], [['Constant', ...r.classify.map((c) => c.constant)], ...r.vars.map((v, j) => [v, ...r.classify.map((c) => c.coef[j])])]),
      '## Classification table (rows: actual group, columns: predicted)',
      table(['Actual', ...r.groups, '% correct'], r.groups.map((gn, k) => [gn, ...r.confusion[k].map(String), pct(r.confusion[k][k] / r.n[k])])),
      '### Leave-one-out',
      table(['Actual', ...r.groups, '% correct'], r.groups.map((gn, k) => [gn, ...r.looConfusion[k].map(String), pct(r.looConfusion[k][k] / r.n[k])])),
      'Method: linear discriminant analysis with a pooled within-group covariance (divisor N − k), priors equal to the group proportions, and Rao\'s F for Wilks\' lambda. It assumes each group is roughly multivariate normal with the same covariance.',
    ].join('\n\n');
    return {
      text,
      data: {
        method,
        rows_used: rows.length,
        groups: r.groups,
        accuracy: r.accuracy,
        loo_accuracy: r.looAccuracy,
        wilks: r.wilks,
        functions: r.functions,
        classification_functions: Object.fromEntries(r.groups.map((gn, k) => [gn, { constant: r.classify[k].constant, ...Object.fromEntries(r.vars.map((v, j) => [v, r.classify[k].coef[j]])) }])),
        confusion: r.confusion,
        loo_confusion: r.looConfusion,
        predicted: rows.map((row, i) => ({ row: row + 1, actual: levels[g[i]], predicted: levels[r.predicted[i]], posterior: r.posterior[i] })),
      },
    };
  }

  if (method === 'factor') {
    const vars = numericVars(cols, o.variables, []);
    const rows = completeRows(vars, n);
    const X = rows.map((i) => vars.map((v) => num(v, i)));
    const k = o.n_factors == null ? undefined : Number(o.n_factors);
    const rot = o.rotation === 'none' ? 'none' : 'varimax';
    const r = factorAnalysis(X, vars.map((v) => v.name), k, rot);
    const cum = r.proportion.reduce<number[]>((a, x) => [...a, (a.at(-1) ?? 0) + x], []);
    const fl = Array.from({ length: r.nFactors }, (_, f) => `Factor ${f + 1}`);
    const text = [
      `# Factor analysis of ${r.vars.length} variables`,
      `${r.nFactors} factor${r.nFactors === 1 ? '' : 's'} (${o.n_factors == null ? 'eigenvalues of the correlation matrix above 1' : 'as asked'}), maximum likelihood, ${rot === 'varimax' ? 'varimax rotation' : 'no rotation'}. Together they explain ${pct(cum.at(-1) ?? 0)} of the variance. Bartlett's test of sphericity: chi-square = ${fmt(r.bartlett.chi2)}, DF ${r.bartlett.df}, P ${pStr(r.bartlett.p)}; KMO = ${fmt(r.kmo)} (${kmoWord(r.kmo)}).${dropped(n, rows.length)}`,
      '## Loadings',
      'Loadings are correlations between each variable and each factor. Loadings of 0.4 or more in size are usually taken as meaningful.',
      table(['Variable', ...fl, 'Communality', 'Uniqueness'], r.vars.map((v, j) => [v, ...r.loadings[j], r.communality[j], r.uniqueness[j]])),
      '## Variance explained',
      table(['Factor', 'Sum of squared loadings', '% of variance', 'Cumulative %'], fl.map((f, i) => [f, r.ssLoadings[i], pct(r.proportion[i]), pct(cum[i])])),
      '## Eigenvalues of the correlation matrix',
      table(['Component', 'Eigenvalue'], r.eigenvalues.map((e, i) => [String(i + 1), e])),
      '## Sampling adequacy (KMO) per variable',
      table(['Variable', 'KMO'], r.vars.map((v, j) => [v, r.kmoVar[j]])),
      'Method: maximum-likelihood factor analysis of the correlation matrix, raw varimax rotation, factors ordered by variance explained and signed so each factor\'s largest loading is positive.',
    ].join('\n\n');
    return { text, data: { method, rows_used: rows.length, ...r } };
  }

  if (method === 'time_series') {
    const sc = typeof o.series === 'string' ? pick(cols, o.series) : cols.find(isNumeric);
    if (!sc) throw new SpecError('Give a numeric column for the series.');
    const all = sc.values;
    const first = all.findIndex((v) => v !== null);
    let last = all.length - 1;
    while (last >= 0 && all[last] === null) last--;
    const inner = all.slice(first, last + 1);
    if (inner.some((v) => v === null)) throw new SpecError('The series has a gap: fill or remove missing values between the first and last value.');
    const x = inner.map((_, i) => num({ name: sc.name, values: inner }, i));
    const N = x.length;
    if (N < 10) throw new SpecError('A time series needs at least 10 values.');
    const lags = Math.max(1, Math.min(N - 2, o.lags == null ? Math.min(24, Math.floor(N / 4)) : Number(o.lags)));
    const r = acf(x, lags);
    const lim = acfLimits(r, N);
    const pa = pacf(x, Math.min(lags, Math.floor(N / 2) - 1));
    const pl = 1.959964 / Math.sqrt(N);
    const lbLags = [...new Set([Math.min(10, lags), ...(o.period ? [Math.min(Number(o.period), lags), Math.min(2 * Number(o.period), lags)] : [lags])])].sort((a, b) => a - b);
    const lb = lbLags.map((L) => ({ lag: L, ...ljungBox(x, L) }));
    const h = Math.max(1, Math.min(100, o.horizon == null ? 12 : Number(o.horizon)));
    const ar = arModel(x, o.ar_order == null ? undefined : Number(o.ar_order), Math.min(24, Math.floor(10 * Math.log10(N))), h);
    const period = o.period == null ? 0 : Number(o.period);
    const dec = period >= 2 ? decompose(x, period) : null;
    const sigLags = r.map((v, k) => (k > 0 && Math.abs(v) > lim[k] ? k : 0)).filter(Boolean);
    const text = [
      `# Time series: ${sc.name}`,
      `${N} values. ${lb[0].p < 0.05 ? `The values are autocorrelated (Ljung-Box Q = ${fmt(lb[0].Q)} over ${lb[0].lag} lags, P ${pStr(lb[0].p)}), so neighbouring values are not independent.` : `No significant autocorrelation over ${lb[0].lag} lags (Ljung-Box P ${pStr(lb[0].p)}): the series looks like independent noise around its mean.`} An AR(${ar.p}) model ${o.ar_order == null ? '(order chosen by AIC) ' : ''}forecasts the next ${h} values with 95% prediction intervals.`,
      '## Autocorrelation',
      `Bars outside ±limit are significant at 5%. ${sigLags.length ? `Significant lags: ${sigLags.slice(0, 12).join(', ')}${sigLags.length > 12 ? ', …' : ''}.` : 'No lag is significant.'} PACF limits are ±${fmt(pl)}.`,
      table(['Lag', 'ACF', '95% limit (±)', 'PACF'], r.slice(1).map((v, i) => [String(i + 1), v, lim[i + 1], pa[i + 1] ?? ''])),
      '## Ljung-Box test',
      table(['Lags', 'Q', 'DF', 'P value'], lb.map((b) => [String(b.lag), b.Q, String(b.df), formatP(b.p)])),
      ...(dec
        ? [
            `## Seasonal decomposition (additive, season of ${period})`,
            'Trend is a centered moving average over one season; the seasonal effects are the average deviation from trend at each position and sum to zero.',
            table(['Position in season', 'Seasonal effect'], dec.indices.map((v, i) => [String(i + 1), v])),
          ]
        : []),
      `## AR(${ar.p}) model`,
      table(['Term', 'Estimate', 'SE'], ar.params.map((v, i) => [i === 0 ? 'Constant' : `AR lag ${i}`, v, ar.se[i]])),
      `Residual variance ${fmt(ar.sigma2)} (residual SD ${fmt(Math.sqrt(ar.sigma2))}), ${ar.nobs} observations used, AIC ${fmt(ar.aic)}.`,
      '### Forecast',
      table(['Steps ahead', 'Forecast', '95% lower', '95% upper'], ar.forecast.map((f) => [String(f.h), f.mean, f.lower, f.upper])),
      'Method: sample ACF with Bartlett limits, PACF by Yule-Walker, Ljung-Box test; AR(p) with a constant by conditional least squares, order by AIC on a common sample; prediction intervals assume normal errors and a stationary series. Difference a series with a clear trend first if the AR fit looks poor.',
    ].join('\n\n');
    return {
      text,
      data: { method, n: N, acf: r, acf_limits: lim, pacf: pa, ljung_box: lb, decomposition: dec ? { period, seasonal: dec.indices, trend: dec.trend } : null, ar: { p: ar.p, params: ar.params, se: ar.se, sigma2: ar.sigma2, aic: ar.aic }, forecast: ar.forecast },
    };
  }

  if (method === 'reliability_growth') {
    const sc = typeof o.series === 'string' ? pick(cols, o.series) : cols.find(isNumeric);
    if (!sc) throw new SpecError('Give a numeric column of cumulative test times at each failure.');
    const times = sc.values.filter((v): v is number => typeof v === 'number');
    const T = o.total_time == null ? undefined : Number(o.total_time);
    const r = crowAmsaa(times, T);
    const target = o.target_mtbf == null ? undefined : Number(o.target_mtbf);
    const growing = r.trend.p < 0.05 && r.beta < 1;
    const text = [
      `# Reliability growth (Crow-AMSAA): ${sc.name}`,
      `${r.n} failures in ${fmt(r.T)} units of test time (${r.truncation === 'time' ? 'test stopped at a set time' : 'test stopped at the last failure'}). β = ${fmt(r.beta)} (95% CI ${fmt(r.betaCI[0])} to ${fmt(r.betaCI[1])}): ${r.beta < 1 ? 'failures are coming further apart, so reliability is growing' : r.beta > 1 ? 'failures are coming closer together, so reliability is getting worse' : 'a constant failure rate'}${growing ? ' (significant, P ' + pStr(r.trend.p) + ' against β = 1)' : ` (not significantly different from 1, P ${pStr(r.trend.p)})`}. The current (instantaneous) MTBF is ${fmt(r.mtbfInstant)}, against a cumulative MTBF of ${fmt(r.mtbfCumulative)}.`,
      '## Estimates',
      table(['Quantity', 'Value'], [
        ['Shape β (maximum likelihood)', r.beta],
        [`Shape β, unbiased`, r.betaUnbiased],
        ['β, 95% confidence interval', `${fmt(r.betaCI[0])} to ${fmt(r.betaCI[1])}`],
        ['Scale λ', r.lambda],
        ['Growth rate α = 1 − β (Duane slope)', 1 - r.beta],
        ['Failure intensity at the end of test', r.failureIntensity],
        ['Instantaneous MTBF at the end of test', r.mtbfInstant],
        ['Cumulative MTBF', r.mtbfCumulative],
        ['Test of β = 1: chi-square', `${fmt(r.trend.chi2)} on ${r.trend.df} DF, P ${pStr(r.trend.p)}`],
        ...(target != null && Number.isFinite(target) ? [[`Test time to reach an MTBF of ${fmt(target)}`, Number.isFinite(r.timeToMtbf(target)) ? r.timeToMtbf(target) : 'never, as reliability is not growing'] as (string | number)[]] : []),
      ]),
      '## Duane plot points',
      'Plot cumulative MTBF against cumulative test time on log-log axes: a straight rising line means steady growth.',
      table(['Failure', 'Cumulative time', 'Cumulative MTBF', 'Expected failures by then'], r.duane.map((d, i) => [String(i + 1), d.t, d.mtbf, r.expected(d.t)])),
      'Method: Crow-AMSAA power-law process (MIL-HDBK-189C), maximum likelihood, chi-square bounds for β with 2n (time truncated) or 2(n − 1) (failure truncated) degrees of freedom. It assumes fixes are made as failures occur, with no sudden design changes partway through.',
    ].join('\n\n');
    return { text, data: { method, n: r.n, total_time: r.T, truncation: r.truncation, beta: r.beta, beta_unbiased: r.betaUnbiased, beta_ci: r.betaCI, lambda: r.lambda, trend_test: r.trend, mtbf_instantaneous: r.mtbfInstant, mtbf_cumulative: r.mtbfCumulative, duane: r.duane } };
  }

  if (method === 'decision_tree') {
    if (typeof o.response !== 'string') throw new SpecError('decision_tree needs options.response: the outcome column.');
    const yc = pick(cols, o.response);
    const cat = Array.isArray(o.categorical) ? o.categorical.map(String) : [];
    const pred = Array.isArray(o.variables) && o.variables.length ? o.variables.map((v) => pick(cols, String(v))) : cols.filter((c) => c.name !== yc.name);
    if (!pred.length) throw new SpecError('Give at least one predictor column.');
    const rows = completeRows([yc, ...pred], n);
    // Text (or listed) predictors become one 0/1 column per level.
    const feats: { name: string; get: (i: number) => number }[] = [];
    for (const c of pred) {
      if (isNumeric(c) && !cat.includes(c.name)) feats.push({ name: c.name, get: (i) => c.values[i] as number });
      else {
        const lv = [...new Set(rows.map((i) => String(c.values[i])))];
        if (lv.length > 30) throw new SpecError(`"${c.name}" has ${lv.length} different text values: too many levels for a tree.`);
        for (const l of lv) feats.push({ name: `${c.name} = ${l}`, get: (i) => (String(c.values[i]) === l ? 1 : 0) });
      }
    }
    const X = rows.map((i) => feats.map((f) => f.get(i)));
    const classify = !isNumeric(yc) || cat.includes(yc.name);
    const classes = classify ? [...new Set(rows.map((i) => String(yc.values[i])))] : null;
    const y = rows.map((i) => (classes ? classes.indexOf(String(yc.values[i])) : (yc.values[i] as number)));
    const opt = { maxDepth: Math.max(1, Math.min(10, o.max_depth == null ? 4 : Number(o.max_depth))), minLeaf: Math.max(1, o.min_leaf == null ? 5 : Number(o.min_leaf)) };
    const r = decisionTree(X, y, feats.map((f) => f.name), classes, opt, o.folds == null ? 10 : Number(o.folds));
    const imp = r.vars.map((v, j) => [v, r.importance[j]] as [string, number]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const scoreName = classes ? 'accuracy' : 'R²';
    const sc = (x: number) => (classes ? pct(x) : fmt(x));
    const text = [
      `# ${classes ? 'Classification' : 'Regression'} tree for ${yc.name}`,
      `${r.leaves} leaves, ${r.depth} levels deep (at most ${opt.maxDepth}, at least ${opt.minLeaf} rows per leaf). Training ${scoreName} ${sc(r.trainScore)}; ${r.folds}-fold cross-validated ${scoreName} ${sc(r.cvScore)}, the better guide to new data.${imp.length ? ` The most important variable is ${imp[0][0]}.` : ''}${dropped(n, rows.length)}`,
      '## Rules',
      '```\n' + treeRules(r, fmt).join('\n') + '\n```',
      '## Variable importance',
      'The share of the total impurity decrease each variable brings to the tree.',
      table(['Variable', 'Importance'], imp.map(([v, x]) => [v, pct(x)])),
      ...(classes && r.confusion
        ? ['## Classification table (training rows; rows: actual, columns: predicted)', table(['Actual', ...classes], classes.map((c, k) => [c, ...r.confusion![k].map(String)]))]
        : []),
      `Method: CART with ${classes ? 'Gini impurity' : 'squared error'}, binary splits halfway between neighbouring values; text predictors as one yes/no column per level. A single tree is easy to read but unstable: small changes in the data can change the splits.`,
    ].join('\n\n');
    return { text, data: { method, kind: r.kind, rows_used: rows.length, leaves: r.leaves, depth: r.depth, train_score: r.trainScore, cv_score: r.cvScore, folds: r.folds, importance: Object.fromEntries(r.vars.map((v, j) => [v, r.importance[j]])), rules: treeRules(r, fmt), tree: r.root } };
  }

  if (method === 'conjoint') {
    const choice = typeof o.choice_set === 'string' || typeof o.chosen === 'string';
    const cat = Array.isArray(o.categorical) ? o.categorical.map(String) : [];
    const used: string[] = [];
    let setC: Column | undefined;
    let chC: Column | undefined;
    let yC: Column | undefined;
    if (choice) {
      if (typeof o.choice_set !== 'string' || typeof o.chosen !== 'string') throw new SpecError('Choice-based conjoint needs both options.choice_set and options.chosen.');
      setC = pick(cols, o.choice_set);
      chC = pick(cols, o.chosen);
      used.push(setC.name, chC.name);
    } else {
      if (typeof o.response !== 'string') throw new SpecError('conjoint needs options.response (the rating column) for ratings-based data, or options.choice_set and options.chosen for choice-based data.');
      yC = pick(cols, o.response);
      used.push(yC.name);
    }
    const ac = Array.isArray(o.attributes) && o.attributes.length ? o.attributes.map((v) => pick(cols, String(v))) : cols.filter((c) => !used.includes(c.name));
    if (!ac.length) throw new SpecError('Give at least one attribute column.');
    const rows = completeRows([...(setC ? [setC, chC!] : [yC!]), ...ac], n);
    const attrs: Attribute[] = ac.map((c) => {
      if (isNumeric(c) && !cat.includes(c.name)) return { name: c.name, levels: null, values: rows.map((i) => c.values[i] as number) };
      const levels = [...new Set(rows.map((i) => String(c.values[i])))];
      return { name: c.name, levels, values: rows.map((i) => levels.indexOf(String(c.values[i]))) };
    });
    let r: ConjointResult;
    if (choice) {
      const setIds = rows.map((i) => String(setC!.values[i]));
      const uniq = [...new Set(setIds)];
      r = choiceConjoint(attrs, setIds.map((s) => uniq.indexOf(s)), rows.map((i) => (Number(chC!.values[i]) === 1 ? 1 : 0)));
    } else r = ratingsConjoint(attrs, rows.map((i) => num(yC!, i)));
    const top = [...r.importance].sort((a, b) => b.share - a.share);
    const f = r.fit;
    const fitLine =
      r.kind === 'ratings'
        ? `The model explains ${pct(f.r2)} of the variation in ratings (adjusted ${pct(f.adjR2)}; F(${f.df1}, ${f.df2}) = ${fmt(f.F)}, P ${pStr(f.p)}).`
        : `${f.sets} choice sets. Likelihood-ratio test against picking at random: chi-square ${fmt(f.lr)} on ${f.df} DF, P ${pStr(f.p)}; McFadden pseudo R² ${fmt(f.pseudoR2)}.`;
    const text = [
      `# ${r.kind === 'ratings' ? 'Ratings-based' : 'Choice-based'} conjoint analysis`,
      `${top[0].attribute} matters most (${pct(top[0].share)} of importance). ${fitLine}${dropped(n, rows.length)}`,
      '## Attribute importance',
      'The range of each attribute\'s part-worths as a share of the sum of ranges.',
      table(['Attribute', 'Range', 'Importance'], top.map((x) => [x.attribute, x.range, pct(x.share)])),
      `## Part-worths (${r.kind === 'ratings' ? 'rating points' : 'utilities on the logit scale'})`,
      'Text attributes are effects-coded, so each attribute\'s part-worths sum to zero; the last level is minus the sum of the others. Higher is preferred.',
      table(['Attribute', 'Level', 'Part-worth', 'SE', 'P value'], [
        ...(r.intercept != null ? [['Intercept', '', r.intercept, '', '']] : []),
        ...r.terms.map((t) => [t.attribute, t.level, t.estimate, t.se == null ? '' : t.se, t.p == null ? '' : formatP(t.p)] as (string | number)[]),
      ]),
      r.kind === 'ratings'
        ? 'Method: ordinary least squares on effects-coded attributes; numeric attributes enter as a straight line. Pool the ratings of several respondents only if they agree; otherwise fit each person separately.'
        : 'Method: conditional (McFadden) logit by Newton-Raphson, SEs from the information matrix. For a numeric price, the money value of a part-worth difference is the difference divided by minus the price coefficient.',
    ].join('\n\n');
    return { text, data: { method, kind: r.kind, rows_used: rows.length, importance: r.importance, part_worths: r.terms, intercept: r.intercept, fit: r.fit } };
  }

  // pls
  const rnames = Array.isArray(o.responses) ? o.responses.map(String) : [];
  if (!rnames.length) throw new SpecError('pls needs options.responses: the response column(s).');
  const ys = rnames.map((x) => pick(cols, x));
  const xs = numericVars(cols, o.variables, rnames);
  if (!xs.length) throw new SpecError('Give at least one numeric predictor column.');
  const rows = completeRows([...xs, ...ys], n);
  const X = rows.map((i) => xs.map((v) => num(v, i)));
  const Y = rows.map((i) => ys.map((v) => num(v, i)));
  const r = pls(X, Y, xs.map((v) => v.name), rnames, o.n_components == null ? undefined : Number(o.n_components));
  const A = r.nComponents;
  const bestQ2 = r.q2[A - 1];
  const cumX = r.r2x.reduce<number[]>((a, x) => [...a, (a.at(-1) ?? 0) + x], []);
  const cumY = r.r2y.reduce<number[]>((a, x) => [...a, (a.at(-1) ?? 0) + x], []);
  const text = [
    `# PLS regression of ${rnames.join(', ')} on ${xs.length} predictors`,
    `${A} component${A === 1 ? '' : 's'} (${r.chosenBy === 'cross-validation' ? 'the number with the highest leave-one-out Q²' : 'as asked'}). They explain ${pct(cumX.at(-1)!)} of the variance in the predictors and ${pct(cumY.at(-1)!)} in the responses; cross-validated Q² = ${fmt(bestQ2)}. ${bestQ2 > 0.5 ? 'The model predicts well.' : bestQ2 > 0 ? 'The model predicts somewhat better than the mean.' : 'The model does not predict new rows better than the mean: treat the coefficients with caution.'}${dropped(n, rows.length)}`,
    '## Components',
    table(['Components', 'R² X (cumulative)', 'R² Y (cumulative)', 'Q² (leave-one-out)'], r.q2.map((q, a) => [String(a + 1), a < A ? pct(cumX[a]) : '', a < A ? pct(cumY[a]) : '', q])),
    '## Coefficients (original units)',
    table(['', ...rnames], [['Intercept', ...r.intercept], ...r.xVars.map((v, j) => [v, ...r.coef[j]])]),
    '## Fit',
    table(['Response', 'R²', 'RMSE'], rnames.map((y, k) => [y, r.r2[k], r.rmse[k]])),
    '## Variable importance in projection (VIP)',
    'Predictors with a VIP above about 1 matter most to the model; below about 0.8 they contribute little.',
    table(['Predictor', 'VIP'], r.xVars.map((v, j) => [v, r.vip[j]]).sort((a, b) => (b[1] as number) - (a[1] as number))),
    '## X weights',
    table(['Predictor', ...Array.from({ length: A }, (_, a) => `Component ${a + 1}`)], r.xVars.map((v, j) => [v, ...r.weights[j]])),
    'Method: PLS2 by NIPALS on predictors and responses centered and scaled to unit variance; Q² = 1 − PRESS/SS from leave-one-out cross-validation, averaged over responses.',
  ].join('\n\n');
  return {
    text,
    data: { method, rows_used: rows.length, n_components: A, chosen_by: r.chosenBy, q2: r.q2, r2x: r.r2x, r2y: r.r2y, coefficients: Object.fromEntries(rnames.map((y, k) => [y, { intercept: r.intercept[k], ...Object.fromEntries(r.xVars.map((v, j) => [v, r.coef[j][k]])) }])), vip: Object.fromEntries(r.xVars.map((v, j) => [v, r.vip[j]])), r2: r.r2, rmse: r.rmse },
  };
}

function pStr(p: number): string {
  const s = formatP(p);
  return s.startsWith('<') || s.startsWith('>') ? s : `= ${s}`;
}

function kmoWord(k: number): string {
  if (!Number.isFinite(k)) return 'could not be computed';
  return k >= 0.9 ? 'marvelous' : k >= 0.8 ? 'meritorious' : k >= 0.7 ? 'middling' : k >= 0.6 ? 'mediocre' : k >= 0.5 ? 'miserable' : 'unacceptable: these variables share too little to factor';
}
