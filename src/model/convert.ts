/**
 * Changing a table from one type to another. The same functions serve two uses:
 *
 * - a graph "step": a graph of an XY table drawn as bars reads the table through
 *   convertTable(t, 'grouped') on the way to the drawing, and the table itself is never
 *   changed (see viewTable);
 * - Change table type, which replaces the table with the converted one as one undo step.
 *
 * Every table type keeps its data the same way (data sets of values[row][subcolumn], plus
 * X values or row titles), so a conversion is a map from each new cell to an old one.
 * Cells are copied by reference to their source, so excluded values stay excluded.
 */
import type { Cell, DataSet, DataTable, TableKind } from './types';
import { KINDS } from './kinds';
import { letter } from './factory';
import { isSummary } from './summary';
import { formatDate } from './dates';
import { msg } from '../i18n';

/** Choices a conversion can take. Each has a default, so every conversion runs without asking. */
export interface ConvertOptions {
  /** XY, Grouped or Nested to Column: which values make up each new column. */
  columns?: 'perSet' | 'perX' | 'perCell' | 'perSub' | 'pooled';
  /** Multiple variables to XY or Survival: the variable that becomes X (or time), by index. */
  xVar?: number;
  /** Column to Parts of whole: each part's size is its column's total or its mean. */
  value?: 'total' | 'mean';
  /** Column or Multiple variables to Nested: how many neighbouring columns make one group. */
  groupSize?: number;
}

export interface Question {
  key: keyof ConvertOptions;
  label: string;
  choices: { value: string | number; label: string; params?: Record<string, string> }[];
}

export interface Conversion {
  /** clean: maps without asking; ask: has a question with a default; no: not offered. */
  state: 'clean' | 'ask' | 'no';
  /** Why not, for state 'no'. */
  reason?: string;
  questions: Question[];
}

export interface Converted {
  table: DataTable;
  /** Plain sentences on what the conversion leaves out or changes, shown before converting. */
  notes: string[];
}

type Ref = { ds: number; row: number; rep: number } | { value: Cell };

interface OutSet {
  id: string;
  title: string;
  cells: Ref[][];
}

const KIND_ORDER: TableKind[] = ['xy', 'column', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested'];
export { KIND_ORDER };

export function rowCount(t: DataTable): number {
  return Math.max(t.x.length, t.rowTitles?.length ?? 0, ...t.datasets.map((d) => d.values.length), 0);
}

const isNum = (v: Cell | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

function cellOf(t: DataTable, ds: number, row: number, rep: number): Cell {
  return t.datasets[ds]?.values[row]?.[rep] ?? null;
}

/** Every value of the table that a conversion would carry, for the checks below. */
function allValues(t: DataTable): number[] {
  return t.datasets.flatMap((d) => d.values.flat()).filter(isNum);
}

/** How a row is named when it becomes a category: its title, its X value, or its number. */
export function rowLabel(t: DataTable, r: number): string {
  const title = t.rowTitles?.[r];
  if (title) return title;
  const x = t.x[r];
  if (isNum(x)) return t.xDate ? formatDate(x, t.xDate) : String(x);
  return String(r + 1);
}

/** Row titles as numbers when every one of them reads as a number, else null. */
function numericTitles(titles: string[]): number[] | null {
  if (!titles.length) return null;
  const out = titles.map((s) => (s.trim() === '' ? NaN : Number(s)));
  return out.every(Number.isFinite) ? out : null;
}

const wholeCounts = (t: DataTable) => allValues(t).every((v) => v >= 0 && Number.isInteger(v));
const codesIn = (d: DataSet) => d.values.every((row) => row.every((v) => v === null || v === 0 || v === 1));
/** Every data set holds only 1 (event), 0 (censored) or nothing. */
const eventCodes = (t: DataTable) => t.datasets.every(codesIn);

/** Whether a table can become another type, and what the dialog has to ask. */
export function conversion(t: DataTable, to: TableKind): Conversion {
  const from = t.kind;
  const no = (reason: string): Conversion => ({ state: 'no', reason, questions: [] });
  if (from === to) return no(msg('The table is already this type.'));
  if (isSummary(t) && !(to === 'xy' || to === 'grouped'))
    return no(msg('This table is entered as means and errors. Only XY and Grouped tables hold that format.'));
  if (isSummary(t) && from === 'column') return no(msg('This table is entered as means and errors. Only XY and Grouped tables hold that format.'));
  const qs: Question[] = [];
  const n = t.datasets.length;

  switch (to) {
    case 'xy':
      if (from === 'nested') return no(msg('Nested columns have no X values. Change to Multiple variables first.'));
      if (from === 'multi') {
        if (n < 2) return no(msg('Needs at least two variables: one for X and one for Y.'));
        qs.push({ key: 'xVar', label: msg('X values come from'), choices: t.datasets.map((d, i) => ({ value: i, label: d.title })) });
      }
      break;
    case 'column':
      if (from === 'xy')
        qs.push({
          key: 'columns',
          label: msg('Each new column holds'),
          choices: [
            { value: 'perSet', label: msg('One data set, all its values (X is left out)') },
            { value: 'perX', label: msg('One X value of one data set') },
          ],
        });
      if (from === 'grouped')
        qs.push({
          key: 'columns',
          label: msg('Each new column holds'),
          choices: [
            { value: 'perCell', label: msg('One row of one data set') },
            { value: 'perSet', label: msg('One data set, all rows pooled') },
          ],
        });
      if (from === 'nested')
        qs.push({
          key: 'columns',
          label: msg('Each new column holds'),
          choices: [
            { value: 'perSub', label: msg('One subcolumn') },
            { value: 'pooled', label: msg('One group, its subcolumns pooled') },
          ],
        });
      break;
    case 'grouped':
      if (from === 'survival') return no(msg('Survival times and event codes don’t fit rows by columns. Change to Multiple variables first.'));
      break;
    case 'contingency':
      if (from === 'nested') return no(msg('Nested values are measurements, not counts.'));
      if (from !== 'survival' && !wholeCounts(t)) return no(msg('A contingency table holds counts, and some values here are not whole numbers of 0 or more.'));
      break;
    case 'survival':
      if (from === 'xy') {
        if (t.replicates > 1) return no(msg('A survival table has one event code per subject, and this table has replicates.'));
        if (!eventCodes(t)) return no(msg('Survival tables need 1 (event) or 0 (censored) in each data set, and some values here are other numbers.'));
        break;
      }
      if (from === 'multi') {
        if (n < 2) return no(msg('Needs a time variable and at least one variable of event codes.'));
        qs.push({ key: 'xVar', label: msg('Times come from'), choices: t.datasets.map((d, i) => ({ value: i, label: d.title })) });
        if (!t.datasets.some(codesIn)) return no(msg('Survival tables need 1 (event) or 0 (censored) in each data set, and some values here are other numbers.'));
        break;
      }
      return no(msg('This table has no subject times and event codes. Start a Survival table and paste them in.'));
    case 'parts':
      if (from === 'survival' || from === 'nested') return no(msg('These values are not shares of one whole.'));
      if (from === 'column')
        qs.push({
          key: 'value',
          label: msg('Each part’s size is'),
          choices: [
            { value: 'total', label: msg('The total of its column') },
            { value: 'mean', label: msg('The mean of its column') },
          ],
        });
      break;
    case 'multi':
      break;
    case 'nested':
      if (from === 'contingency' || from === 'parts' || from === 'survival') return no(msg('This table has no replicate values to nest.'));
      if (from === 'column' || from === 'multi') {
        const sizes = Array.from({ length: n }, (_, i) => i + 1).filter((s) => n % s === 0 && s > 1);
        if (!sizes.length) return no(msg('Needs at least two columns to put in one group.'));
        qs.push({
          key: 'groupSize',
          label: msg('Columns in each group'),
          choices: sizes.reverse().map((s) => ({ value: s, label: msg('{n} columns per group'), params: { n: String(s) } })),
        });
      }
      break;
  }
  const lossy = convertTable(t, to).notes.length > 0;
  return { state: qs.length || lossy ? 'ask' : 'clean', questions: qs };
}

/** The default answer to each question. */
export function defaultOptions(c: Conversion): ConvertOptions {
  const o: ConvertOptions = {};
  for (const q of c.questions) (o as Record<string, unknown>)[q.key] = q.choices[0]?.value;
  return o;
}

/** Builds the table from cell references, carrying excluded flags with the values. */
function build(src: DataTable, kind: TableKind, sets: OutSet[], extra: Partial<DataTable>): DataTable {
  const reps = KINDS[kind].allowReps ? Math.max(1, ...sets.flatMap((s) => s.cells.map((r) => r.length))) : 1;
  const rows = Math.max(0, ...sets.map((s) => s.cells.length), extra.x?.length ?? 0, extra.rowTitles?.length ?? 0);
  const datasets: DataSet[] = sets.map((s) => {
    const values: Cell[][] = [];
    const excluded: boolean[][] = [];
    let anyEx = false;
    for (let r = 0; r < rows; r++) {
      const row: Cell[] = [];
      const ex: boolean[] = [];
      for (let k = 0; k < reps; k++) {
        const ref = s.cells[r]?.[k];
        if (!ref) {
          row.push(null);
          ex.push(false);
        } else if ('value' in ref) {
          row.push(ref.value);
          ex.push(false);
        } else {
          row.push(cellOf(src, ref.ds, ref.row, ref.rep));
          const e = !!src.datasets[ref.ds]?.excluded?.[ref.row]?.[ref.rep];
          ex.push(e);
          anyEx ||= e;
        }
      }
      values.push(row);
      excluded.push(ex);
    }
    return anyEx ? { id: s.id, title: s.title, values, excluded } : { id: s.id, title: s.title, values };
  });
  const out: DataTable = {
    id: src.id,
    name: src.name,
    kind,
    replicates: reps,
    xTitle: extra.xTitle ?? src.xTitle,
    x: extra.x ?? Array.from({ length: rows }, () => null),
    datasets,
  };
  if (KINDS[kind].hasRowTitles) out.rowTitles = extra.rowTitles ?? Array.from({ length: rows }, (_, r) => String(r + 1));
  if (extra.xDate) out.xDate = extra.xDate;
  if (extra.xErr) out.xErr = extra.xErr;
  if (extra.yFormat) out.yFormat = extra.yFormat;
  if (src.credit) out.credit = src.credit;
  return out;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** The same data set, cell for cell. */
const same = (t: DataTable, i: number, reps = t.replicates): OutSet => ({
  id: t.datasets[i].id,
  title: t.datasets[i].title,
  cells: range(t.datasets[i].values.length).map((r) => range(reps).map((k) => ({ ds: i, row: r, rep: k }))),
});
/** Every filled cell of a data set, in reading order, as rows of one column. */
const flatRefs = (t: DataTable, i: number, rows = range(t.datasets[i]?.values.length ?? 0)): Ref[][] =>
  rows.flatMap((r) => range(t.replicates).filter((k) => cellOf(t, i, r, k) !== null).map((k) => [{ ds: i, row: r, rep: k }]));
const subTitle = (t: DataTable, i: number, k: number) => (t.replicates > 1 ? `${t.datasets[i].title}:${k + 1}` : t.datasets[i].title);
/** The mean of a row's replicates (or their sum), as a plain value. */
function combine(t: DataTable, i: number, r: number, how: 'mean' | 'sum'): Ref {
  if (t.replicates === 1) return { ds: i, row: r, rep: 0 };
  const v = (t.datasets[i].values[r] ?? []).filter(isNum).filter((_, k) => !t.datasets[i].excluded?.[r]?.[k]);
  if (!v.length) return { value: null };
  const s = v.reduce((a, b) => a + b, 0);
  return { value: how === 'sum' ? s : s / v.length };
}

/** The table as another type. Never fails: a pair that isn't offered gives an empty table of that type. */
export function convertTable(t: DataTable, to: TableKind, o: ConvertOptions = {}): Converted {
  const from = t.kind;
  const n = t.datasets.length;
  const R = rowCount(t);
  const notes: string[] = [];
  const labels = range(R).map((r) => rowLabel(t, r));
  const yFormat = isSummary(t) ? t.yFormat : undefined;
  let sets: OutSet[] = [];
  let extra: Partial<DataTable> = {};
  const keepX = () => {
    if (from === 'xy' && t.xErr?.some((v) => v !== null)) notes.push(msg('X error values are left out.'));
  };

  switch (to) {
    case 'xy': {
      if (from === 'grouped' || from === 'contingency' || from === 'parts') {
        const nums = numericTitles(labels);
        if (!nums) notes.push(msg('Row titles are not all numbers, so X becomes 1, 2, 3 in row order.'));
        sets = range(n).map((i) => same(t, i));
        extra = { x: nums ?? range(R).map((r) => r + 1), yFormat };
      } else if (from === 'survival') {
        sets = range(n).map((i) => same(t, i));
        extra = { x: t.x.slice() };
      } else if (from === 'column') {
        const nums = numericTitles(t.datasets.map((d) => d.title));
        if (!nums) notes.push(msg('Column titles are not all numbers, so X becomes 1, 2, 3 in column order.'));
        sets = [{ id: `${t.id}~y`, title: t.name, cells: range(n).map((c) => range(t.datasets[c].values.length).map((k) => ({ ds: c, row: k, rep: 0 }))) }];
        extra = { x: nums ?? range(n).map((c) => c + 1), xTitle: '' };
      } else if (from === 'multi') {
        const xv = Math.min(o.xVar ?? 0, n - 1);
        sets = range(n).filter((i) => i !== xv).map((i) => same(t, i));
        extra = { x: range(R).map((r) => cellOf(t, xv, r, 0)), xTitle: t.datasets[xv]?.title ?? 'X' };
      }
      break;
    }
    case 'column': {
      if (from === 'xy' || from === 'grouped') {
        const how = o.columns ?? (from === 'xy' ? 'perSet' : 'perCell');
        if (how === 'perSet') {
          sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: flatRefs(t, i) }));
          notes.push(from === 'xy' ? msg('X values are left out: each data set’s values are pooled into one column.') : msg('Row titles are left out: each data set’s values are pooled into one column.'));
        } else {
          sets = range(n).flatMap((i) =>
            range(R)
              .filter((r) => flatRefs(t, i, [r]).length)
              .map((r) => ({ id: `${t.datasets[i].id}~${r}`, title: n > 1 ? `${t.datasets[i].title}: ${labels[r]}` : labels[r], cells: flatRefs(t, i, [r]) })),
          );
        }
      } else if (from === 'contingency' || from === 'parts' || from === 'multi') {
        sets = range(n).map((i) => same(t, i, 1));
        if (from !== 'multi') notes.push(msg('Row titles are left out.'));
      } else if (from === 'survival') {
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: range(R).filter((r) => cellOf(t, i, r, 0) !== null && isNum(t.x[r])).map((r) => [{ value: t.x[r] } as Ref]) }));
        notes.push(msg('Each group’s times become a column. Event codes are left out, so censored times count as finished.'));
      } else if (from === 'nested') {
        if ((o.columns ?? 'perSub') === 'pooled') {
          sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: flatRefs(t, i) }));
          notes.push(msg('Subcolumns are pooled, so which value came from which subject is left out.'));
        } else {
          sets = range(n).flatMap((i) => range(t.replicates).map((k) => ({ id: `${t.datasets[i].id}~${k}`, title: subTitle(t, i, k), cells: range(R).map((r) => [{ ds: i, row: r, rep: k } as Ref]) })));
        }
      }
      break;
    }
    case 'grouped': {
      if (from === 'xy') {
        keepX();
        sets = range(n).map((i) => same(t, i));
        extra = { rowTitles: labels, yFormat };
      } else if (from === 'column') {
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: [range(t.datasets[i].values.length).map((k) => ({ ds: i, row: k, rep: 0 }))] }));
        extra = { rowTitles: [t.name] };
      } else if (from === 'contingency' || from === 'parts') {
        sets = range(n).map((i) => same(t, i, 1));
        extra = { rowTitles: labels };
      } else if (from === 'multi') {
        sets = range(n).map((i) => same(t, i, 1));
        extra = { rowTitles: labels, xTitle: 'Row' };
      } else if (from === 'nested') {
        // Each subcolumn (subject) becomes a row; its values become that row's replicates.
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: range(t.replicates).map((k) => range(R).map((r) => ({ ds: i, row: r, rep: k }))) }));
        extra = { rowTitles: range(t.replicates).map((k) => String(k + 1)), xTitle: msg('Subcolumn') };
      }
      break;
    }
    case 'contingency': {
      if (from === 'xy' || from === 'grouped') {
        keepX();
        if (t.replicates > 1) notes.push(msg('Replicates are added together into one count.'));
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: range(R).map((r) => [combine(t, i, r, 'sum')]) }));
        extra = { rowTitles: labels };
      } else if (from === 'column' || from === 'parts' || from === 'multi') {
        sets = range(n).map((i) => same(t, i, 1));
        extra = { rowTitles: labels };
      } else if (from === 'survival') {
        const tally = (i: number, code: number) => t.datasets[i].values.filter((row) => row[0] === code).length;
        sets = [
          { id: `${t.id}~event`, title: msg('Event'), cells: range(n).map((i) => [{ value: tally(i, 1) }]) },
          { id: `${t.id}~censored`, title: msg('Censored'), cells: range(n).map((i) => [{ value: tally(i, 0) }]) },
        ];
        extra = { rowTitles: t.datasets.map((d) => d.title) };
        notes.push(msg('Each group’s events and censored subjects are counted. Their times are left out.'));
      }
      break;
    }
    case 'survival': {
      if (from === 'xy') {
        sets = range(n).map((i) => same(t, i, 1));
        extra = { x: t.x.slice() };
        keepX();
      } else if (from === 'multi') {
        const xv = Math.min(o.xVar ?? 0, n - 1);
        const codes = range(n).filter((i) => i !== xv && codesIn(t.datasets[i]));
        if (codes.length < n - 1) notes.push(msg('Variables that are not all 1 or 0 are left out.'));
        sets = codes.map((i) => same(t, i, 1));
        extra = { x: range(R).map((r) => cellOf(t, xv, r, 0)), xTitle: t.datasets[xv]?.title ?? 'Time' };
      }
      break;
    }
    case 'parts': {
      if (from === 'column') {
        const how = o.value ?? 'total';
        const sizes = t.datasets.map((d) => {
          const v = d.values.map((r) => r[0]).filter((x, r): x is number => isNum(x) && !d.excluded?.[r]?.[0]);
          if (!v.length) return null;
          const s = v.reduce((a, b) => a + b, 0);
          return how === 'total' ? s : s / v.length;
        });
        sets = [{ id: `${t.id}~parts`, title: t.name, cells: sizes.map((v) => [{ value: v }]) }];
        extra = { rowTitles: t.datasets.map((d) => d.title) };
        notes.push(how === 'total' ? msg('Each column becomes one part, sized by its total.') : msg('Each column becomes one part, sized by its mean.'));
      } else if (from === 'xy' || from === 'grouped' || from === 'contingency' || from === 'multi') {
        keepX();
        if (t.replicates > 1) notes.push(msg('Replicates are averaged into one value.'));
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: range(R).map((r) => [combine(t, i, r, 'mean')]) }));
        extra = { rowTitles: labels };
        if (n > 1) notes.push(msg('Slices are drawn from the first data set; the others stay in the table.'));
      }
      break;
    }
    case 'multi': {
      const wide = () =>
        range(n).flatMap((i) => range(t.replicates).map((k) => ({ id: t.replicates > 1 ? `${t.datasets[i].id}~${k}` : t.datasets[i].id, title: subTitle(t, i, k), cells: range(R).map((r) => [{ ds: i, row: r, rep: k } as Ref]) })));
      if (from === 'xy') {
        keepX();
        sets = [{ id: `${t.id}~x`, title: t.xTitle || 'X', cells: range(R).map((r) => [{ value: t.x[r] ?? null } as Ref]) }, ...wide()];
      } else if (from === 'survival') {
        const cells: Ref[][][] = [[], [], []];
        range(R).forEach((r) =>
          range(n).forEach((i) => {
            const c = cellOf(t, i, r, 0);
            if (c === null) return;
            cells[0].push([{ value: t.x[r] ?? null }]);
            cells[1].push([{ ds: i, row: r, rep: 0 }]);
            cells[2].push([{ value: i + 1 }]);
          }),
        );
        sets = [
          { id: `${t.id}~time`, title: t.xTitle || msg('Time'), cells: cells[0] },
          { id: `${t.id}~event`, title: msg('Event'), cells: cells[1] },
          { id: `${t.id}~group`, title: msg('Group'), cells: cells[2] },
        ];
        notes.push(msg('One row per subject. Group is coded 1, 2, 3 in data set order.'));
      } else {
        if (t.rowTitles?.some(Boolean)) notes.push(msg('Row titles are left out.'));
        sets = wide();
      }
      break;
    }
    case 'nested': {
      if (from === 'xy' || from === 'grouped') {
        if (from === 'xy') notes.push(msg('X values are left out.'));
        // Each row (subject) becomes a subcolumn; its replicates become the values in it.
        sets = range(n).map((i) => ({ id: t.datasets[i].id, title: t.datasets[i].title, cells: range(t.replicates).map((k) => range(R).map((r) => ({ ds: i, row: r, rep: k }))) }));
      } else if (from === 'column' || from === 'multi') {
        const size = Math.max(1, Math.min(o.groupSize ?? n, n));
        const groups = Math.ceil(n / size);
        const len = Math.max(0, ...t.datasets.map((d) => d.values.length));
        sets = range(groups).map((g) => ({
          id: `${t.id}~g${g}`,
          title: groups === 1 ? t.name : `${msg('Group')} ${letter(g)}`,
          cells: range(len).map((r) => range(size).filter((s) => g * size + s < n).map((s) => ({ ds: g * size + s, row: r, rep: 0 }))),
        }));
      }
      break;
    }
  }
  const table = build(t, to, sets, extra);
  return { table, notes };
}

/** The table a graph draws: the table itself, or the table read through the graph's step. */
export function viewTable(t: DataTable, view: { kind: TableKind; opts?: ConvertOptions } | null | undefined): DataTable {
  if (!view || view.kind === t.kind) return t;
  return convertTable(t, view.kind, view.opts).table;
}
