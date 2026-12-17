/**
 * Build a real LDGraph project from the plain JSON of spec.ts.
 *
 * Every table, analysis and graph is made with the app's own factories and checked with
 * the app's own rules (which analyses fit which table, which graph types fit, how many
 * data sets an analysis takes), so the result opens in the app as if typed there.
 */
import { ANALYSES, type AnalysisDef } from '../analysis/registry';
import { typeStates } from '../graph/graphTypes';
import { emptyProject, letter, newGraph, newTable } from '../model/factory';
import { KINDS } from '../model/kinds';
import { SUMMARY_KINDS, summaryWidth, Y_FORMATS } from '../model/summary';
import type { Analysis, AnalysisOptions, Cell, DataTable, Graph, GraphOptions, Project, TableKind, YFormat } from '../model/types';
import { uid } from '../model/ids';
import { codeFor } from '../model/levels';
import { LIMITS, SpecError, type AnalysisSpec, type DataSetSpec, type GraphSpec, type Num, type ProjectSpec, type TableRef, type TableSpec } from './spec';

const TABLE_KINDS = Object.keys(KINDS) as TableKind[];

function text(v: unknown, what: string, fallback = ''): string {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'string') throw new SpecError(`${what} must be text.`);
  if (v.length > LIMITS.text) throw new SpecError(`${what} is longer than ${LIMITS.text} characters.`);
  return v;
}

function num(v: unknown, what: string): Cell {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new SpecError(`${what} must be a finite number or null.`);
    return v;
  }
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  throw new SpecError(`${what} must be a number or null, not ${JSON.stringify(v).slice(0, 40)}.`);
}

function list<T>(v: unknown, what: string): T[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new SpecError(`${what} must be a list.`);
  return v as T[];
}

/** Rows of replicates from a data set's values: plain numbers become one-replicate rows. */
function rowsOf(values: (Num | Num[])[], what: string): Cell[][] {
  return values.map((r, i) => (Array.isArray(r) ? r.map((v, k) => num(v, `${what} row ${i + 1} value ${k + 1}`)) : [num(r, `${what} row ${i + 1}`)]));
}

function buildTable(s: TableSpec, i: number, budget: { values: number }): DataTable {
  const where = `tables[${i}]`;
  if (!s || typeof s !== 'object') throw new SpecError(`${where} must be an object.`);
  if (!TABLE_KINDS.includes(s.type)) throw new SpecError(`${where}.type must be one of ${TABLE_KINDS.join(', ')}.`);
  const kind = s.type;
  const info = KINDS[kind];
  const name = text(s.name, `${where}.name`) || `Data ${i + 1}`;
  const sets = list<DataSetSpec>(s.data_sets, `${where}.data_sets`);
  if (!sets.length) throw new SpecError(`${where} needs at least one data set in data_sets.`);
  if (sets.length > LIMITS.dataSets) throw new SpecError(`${where} has more than ${LIMITS.dataSets} data sets.`);

  let entry: YFormat | undefined;
  if (s.entry !== undefined && s.entry !== 'replicates') {
    if (!(s.entry in Y_FORMATS)) throw new SpecError(`${where}.entry must be "replicates" or one of ${Object.keys(Y_FORMATS).join(', ')}.`);
    if (!SUMMARY_KINDS.includes(kind)) throw new SpecError(`${where}: only ${SUMMARY_KINDS.join(', ')} tables can be entered as summaries.`);
    entry = s.entry;
  }

  // Survival data can come as times and events per group; each subject becomes a row.
  let x: Cell[] = list<Num>(s.x, `${where}.x`).map((v, r) => num(v, `${where}.x row ${r + 1}`));
  let setRows: Cell[][][];
  const catLevels: (string[] | undefined)[] = [];
  if (kind === 'survival' && sets.some((d) => d.times !== undefined)) {
    x = [];
    setRows = sets.map(() => []);
    sets.forEach((d, g) => {
      const times = list<Num>(d.times, `${where}.data_sets[${g}].times`);
      const events = list<Num>(d.events, `${where}.data_sets[${g}].events`);
      if (events.length && events.length !== times.length) throw new SpecError(`${where}.data_sets[${g}]: times and events must be the same length.`);
      times.forEach((tm, j) => {
        const ev = events.length ? num(events[j], `${where}.data_sets[${g}].events row ${j + 1}`) : 1;
        if (ev !== 0 && ev !== 1) throw new SpecError(`${where}.data_sets[${g}].events must hold 1 (event) or 0 (censored).`);
        x.push(num(tm, `${where}.data_sets[${g}].times row ${j + 1}`));
        sets.forEach((_, h) => setRows[h].push([h === g ? ev : null]));
      });
    });
  } else {
    setRows = sets.map((d, g) => {
      const vals = list<Num | Num[]>(d.values, `${where}.data_sets[${g}].values`);
      // On a Multiple variables table, a column of text labels becomes a category column.
      if (kind === 'multi' && (vals as unknown[]).some((v) => typeof v === 'string' && v.trim() !== '' && !Number.isFinite(Number(v)))) {
        let levels: string[] = [];
        const codes = (vals as unknown[]).map((v, r) => {
          if (Array.isArray(v)) throw new SpecError(`${where}.data_sets[${g}] row ${r + 1}: a text column takes one label per row.`);
          if (v === null || v === undefined) return [null];
          const c = codeFor(levels, text(String(v), `${where}.data_sets[${g}] row ${r + 1}`));
          levels = c.levels;
          return [c.code];
        });
        catLevels[g] = levels;
        return codes;
      }
      return rowsOf(vals, `${where}.data_sets[${g}]`);
    });
  }

  const width = entry ? summaryWidth(entry) : info.allowReps ? Math.max(1, ...setRows.flatMap((rows) => rows.map((r) => r.length))) : 1;
  if (!info.allowReps && !entry && setRows.some((rows) => rows.some((r) => r.length > 1)))
    throw new SpecError(`${where}: ${info.name} tables take one value per row; give each data set's values as a flat list.`);
  if (entry && setRows.some((rows) => rows.some((r) => r.length !== width && r.some((v) => v !== null))))
    throw new SpecError(`${where}: each row of a table entered as "${Y_FORMATS[entry as Exclude<YFormat, 'replicates'>].label}" is a list of ${width} numbers (${Y_FORMATS[entry as Exclude<YFormat, 'replicates'>].subs.join(', ')}).`);

  const titles = list<string>(s.row_titles, `${where}.row_titles`).map((v, r) => text(v, `${where}.row_titles[${r}]`));
  const rows = Math.max(info.hasX ? x.length : 0, info.hasRowTitles ? titles.length : 0, ...setRows.map((r) => r.length));
  if (!rows) throw new SpecError(`${where} has no values.`);
  budget.values += rows * width * sets.length;
  if (budget.values > LIMITS.values) throw new SpecError(`The project has more than ${LIMITS.values.toLocaleString('en-US')} values. Open bigger data in the app instead.`);
  if (info.hasX && x.length === 0 && kind === 'xy') throw new SpecError(`${where} is an XY table, so it needs x: one X value per row.`);
  if (!info.hasX && s.x !== undefined) throw new SpecError(`${where}: ${info.name} tables have no X column. Use row_titles for row names${kind === 'column' ? ', or make it an XY table' : ''}.`);

  const t = newTable(kind, name, { datasets: sets.length, rows, replicates: width, yFormat: entry });
  if (info.hasX) t.x = Array.from({ length: rows }, (_, r) => x[r] ?? null);
  // The row-title column of a Grouped table is unnamed unless given, so graphs don't say "Row".
  if (info.hasX || info.hasRowTitles) t.xTitle = text(s.x_title, `${where}.x_title`, kind === 'grouped' ? '' : t.xTitle);
  if (info.hasRowTitles) t.rowTitles = Array.from({ length: rows }, (_, r) => titles[r] ?? '');
  t.datasets.forEach((ds, g) => {
    ds.title = text(sets[g].title, `${where}.data_sets[${g}].title`) || ds.title;
    ds.values = Array.from({ length: rows }, (_, r) => Array.from({ length: t.replicates }, (_, k) => setRows[g][r]?.[k] ?? null));
    if (catLevels[g]) ds.levels = catLevels[g];
  });
  return t;
}

function findIn<T extends { name: string }>(items: T[], ref: TableRef, what: string): T {
  if (typeof ref === 'number') {
    const it = items[ref];
    if (!it) throw new SpecError(`There is no ${what} number ${ref} (counting from 0).`);
    return it;
  }
  const it = items.find((x) => x.name === ref) ?? items.find((x) => x.name.toLowerCase() === String(ref).toLowerCase());
  if (!it) throw new SpecError(`There is no ${what} named "${ref}". The ${what}s are: ${items.map((x) => `"${x.name}"`).join(', ')}.`);
  return it;
}

function tableFor(tables: DataTable[], ref: TableRef | undefined, where: string): DataTable {
  if (ref === undefined) {
    if (tables.length === 1) return tables[0];
    throw new SpecError(`${where}.table is needed when the project has more than one table.`);
  }
  return findIn(tables, ref, 'table');
}

/** The analyses that fit a table, for messages and the guide. */
export function analysesFor(t: Pick<DataTable, 'kind' | 'yFormat'>): AnalysisDef[] {
  const summary = !!t.yFormat && t.yFormat !== 'replicates';
  return ANALYSES.filter((a) => a.tables.includes(t.kind) && !a.makesTable && !(a.rawOnly && summary));
}

function buildAnalysis(s: AnalysisSpec, i: number, tables: DataTable[]): Analysis {
  const where = `analyses[${i}]`;
  if (!s || typeof s !== 'object') throw new SpecError(`${where} must be an object.`);
  const t = tableFor(tables, s.table, where);
  const fits = analysesFor(t);
  const def = fits.find((a) => a.type === s.type);
  if (!def) {
    const made = ANALYSES.find((a) => a.type === s.type);
    if (made?.makesTable) throw new SpecError(`${where}: "${s.type}" makes a new data table, which the API doesn't do. Transform the values before sending them.`);
    throw new SpecError(`${where}: "${s.type}" doesn't fit the ${KINDS[t.kind].name} table "${t.name}". Analyses that fit: ${fits.map((a) => a.type).join(', ')}.`);
  }
  const picked = s.data_sets === undefined ? t.datasets.map((d) => d.id) : list<string | number>(s.data_sets, `${where}.data_sets`).map((ref) => {
    if (typeof ref === 'number') {
      const d = t.datasets[ref];
      if (!d) throw new SpecError(`${where}.data_sets: "${t.name}" has no data set number ${ref} (counting from 0).`);
      return d.id;
    }
    const d = t.datasets.find((x) => x.title === ref) ?? t.datasets.find((x, k) => letter(k) === ref || x.title.toLowerCase() === ref.toLowerCase());
    if (!d) throw new SpecError(`${where}.data_sets: "${t.name}" has no data set "${ref}". Its data sets are: ${t.datasets.map((x) => `"${x.title}"`).join(', ')}.`);
    return d.id;
  });
  if (picked.length < def.minSets) throw new SpecError(`${where}: ${def.name} needs at least ${def.minSets} data set${def.minSets === 1 ? '' : 's'}.`);
  if (def.maxSets && picked.length > def.maxSets) throw new SpecError(`${where}: ${def.name} takes ${def.maxSets === def.minSets ? 'exactly' : 'at most'} ${def.maxSets} data sets. Choose them with data_sets.`);
  const options = s.options ?? {};
  if (typeof options !== 'object' || Array.isArray(options)) throw new SpecError(`${where}.options must be an object.`);
  const opts = structuredClone(options) as AnalysisOptions;
  // Variables are named by data set title here; the app stores their ids.
  for (const key of ['yVar', 'timeVar', 'eventVar', 'exposureVar', 'grrPart', 'grrOperator'] as const) {
    const v = opts[key];
    if (v === undefined) continue;
    const d = t.datasets.find((x) => x.id === v || x.title === v) ?? t.datasets.find((_, k) => letter(k) === v);
    if (!d) throw new SpecError(`${where}.options.${key}: "${t.name}" has no data set "${v}".`);
    opts[key] = d.id;
  }
  for (const key of ['glmFactors', 'doeFactors'] as const) {
    const list = opts[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new SpecError(`${where}.options.${key} must be a list of data set titles.`);
    opts[key] = list.map((v) => {
      const d = t.datasets.find((x) => x.id === v || x.title === v) ?? t.datasets.find((_, k) => letter(k) === v);
      if (!d) throw new SpecError(`${where}.options.${key}: "${t.name}" has no data set "${v}".`);
      return d.id;
    });
  }
  return {
    id: uid('an'),
    name: text(s.name, `${where}.name`) || `${def.name} of ${t.name}`,
    type: def.type,
    tableId: t.id,
    datasetIds: picked,
    options: opts,
  };
}

/** Graph settings a caller may not set: they hold ids that only the builder knows. */
const OWN_KEYS: (keyof GraphOptions)[] = ['comparisonsFrom', 'fitFrom', 'series', 'view'];

function buildGraph(s: GraphSpec, i: number, tables: DataTable[], analyses: Analysis[]): Graph {
  const where = `graphs[${i}]`;
  if (!s || typeof s !== 'object') throw new SpecError(`${where} must be an object.`);
  const t = tableFor(tables, s.table, where);
  const g = newGraph(t);
  if (s.type !== undefined) {
    const states = typeStates(t);
    const st = states.find((x) => x.id === s.type);
    if (!st) throw new SpecError(`${where}.type "${s.type}" isn't a graph type. Types for this table: ${states.filter((x) => x.state !== 'no').map((x) => x.id).join(', ')}.`);
    if (st.state === 'no') throw new SpecError(`${where}: a ${st.name.toLowerCase()} doesn't fit the ${KINDS[t.kind].name} table "${t.name}". ${st.note}`);
    Object.assign(g.options, st.patch);
  }
  const extra = s.options ?? {};
  if (typeof extra !== 'object' || Array.isArray(extra)) throw new SpecError(`${where}.options must be an object.`);
  for (const [k, v] of Object.entries(extra)) if (!OWN_KEYS.includes(k as keyof GraphOptions)) (g.options as unknown as Record<string, unknown>)[k] = structuredClone(v);
  if (s.title !== undefined) g.options.title = text(s.title, `${where}.title`);
  if (s.x_title !== undefined) g.options.xTitle = text(s.x_title, `${where}.x_title`);
  if (s.y_title !== undefined) g.options.yTitle = text(s.y_title, `${where}.y_title`);
  if (s.error_bars !== undefined) {
    if (!['sd', 'sem', 'ci95', 'none'].includes(s.error_bars)) throw new SpecError(`${where}.error_bars must be sd, sem, ci95 or none.`);
    g.options.errorBar = s.error_bars;
  }
  g.name = g.options.title || t.name;

  // Brackets and curves: the named analysis, else the first one of this table that draws.
  const stepped = !!g.options.view && g.options.view.kind !== t.kind;
  if (s.analysis !== false && !stepped) {
    const own = analyses.filter((a) => a.tableId === t.id);
    const drawsOf = (a: Analysis) => ANALYSES.find((d) => d.type === a.type)?.draws;
    let a: Analysis | undefined;
    if (s.analysis !== undefined) {
      a = findIn(analyses, s.analysis, 'analysis');
      if (a.tableId !== t.id) throw new SpecError(`${where}.analysis "${a.name}" is of another table; a graph draws results of its own table.`);
      if (!drawsOf(a)) throw new SpecError(`${where}.analysis "${a.name}" has nothing to draw on a graph (only comparisons and fitted curves are drawn).`);
    } else a = own.find((x) => drawsOf(x));
    if (a) {
      if (drawsOf(a) === 'comparisons') g.options.comparisonsFrom = a.id;
      else g.options.fitFrom = a.id;
    }
  }
  return g;
}

/** Turn a ProjectSpec into a project. Throws SpecError with a message to act on. */
export function buildProject(spec: ProjectSpec): Project {
  if (!spec || typeof spec !== 'object') throw new SpecError('Send a project: an object with a tables list.');
  const tableSpecs = list<TableSpec>(spec.tables, 'tables');
  if (!tableSpecs.length) throw new SpecError('A project needs at least one table in tables.');
  if (tableSpecs.length > LIMITS.tables) throw new SpecError(`A project can have up to ${LIMITS.tables} tables here.`);
  const anSpecs = list<AnalysisSpec>(spec.analyses, 'analyses');
  if (anSpecs.length > LIMITS.analyses) throw new SpecError(`A project can have up to ${LIMITS.analyses} analyses here.`);
  const grSpecs = spec.graphs === undefined ? null : list<GraphSpec>(spec.graphs, 'graphs');
  if (grSpecs && grSpecs.length > LIMITS.graphs) throw new SpecError(`A project can have up to ${LIMITS.graphs} graphs here.`);

  const budget = { values: 0 };
  const tables = tableSpecs.map((s, i) => buildTable(s, i, budget));
  const names = new Set<string>();
  for (const t of tables) {
    if (names.has(t.name)) throw new SpecError(`Two tables are named "${t.name}". Give each table its own name.`);
    names.add(t.name);
  }
  const analyses = anSpecs.map((s, i) => buildAnalysis(s, i, tables));
  const graphs = (grSpecs ?? tables.map((_, i) => ({ table: i }) as GraphSpec)).map((s, i) => buildGraph(s, i, tables, analyses));
  const p = emptyProject();
  p.info = { title: text(spec.title, 'title') || tables[0].name, experimenter: '', notes: text(spec.notes, 'notes') };
  p.tables = tables;
  p.analyses = analyses;
  p.graphs = graphs;
  return p;
}
