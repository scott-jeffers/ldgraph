/**
 * Analyses offered only through the connector (API and MCP server), not in the app's Analyze
 * dialog: discriminant analysis, factor analysis and PLS regression. Each takes named columns,
 * drops rows with a missing value in a column it uses, and answers in Markdown with the same
 * numbers as structured data. The statistics live in src/stats with their references.
 */
import { discriminant } from '../stats/discriminant';
import { factorAnalysis } from '../stats/factor';
import { pls } from '../stats/pls';
import { fmt, formatP } from '../stats/format';
import { SpecError } from './spec';

export const ADVANCED_METHODS = ['discriminant', 'factor', 'pls'] as const;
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
        'discriminant: linear discriminant analysis, predicting a group from several measurements. factor: exploratory factor analysis (maximum likelihood, varimax). pls: partial least squares regression of one or more responses on many correlated predictors.',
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
