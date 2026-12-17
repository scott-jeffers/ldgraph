/**
 * Formulas in data tables, spreadsheet style: "=AVERAGE(B1:D1)", "=A2*2", "='Calibration'!B3".
 *
 * Columns are lettered as they appear in the grid, without the row-title column: on an XY
 * table A is X, then the error column if there is one, then each data set's replicates in
 * turn; on other tables A is the first data set's first replicate. Rows count from 1.
 * A "$" before the letters or the number keeps that part fixed when a formula is filled.
 *
 * The parser is our own (no eval). A table keeps both each formula and the last value it
 * gave, in the ordinary value arrays, so every analysis, graph and older copy of LDGraph
 * reads the numbers without knowing about formulas.
 */
import type { Cell, DataTable, Project } from './types';
import { KINDS } from './kinds';
import { remapGridRows } from './gridView';

// ---------- Columns and addresses ----------

/** A grid column: X (-1), X error (-3) or a data set's replicate. */
export interface FCol {
  col: number;
  rep: number;
}

/** The lettered columns of a table, in grid order. */
export function formulaCols(t: DataTable): FCol[] {
  const out: FCol[] = [];
  if (KINDS[t.kind].hasX) out.push({ col: -1, rep: 0 });
  if (t.kind === 'xy' && t.xErr) out.push({ col: -3, rep: 0 });
  t.datasets.forEach((_, i) => {
    for (let k = 0; k < t.replicates; k++) out.push({ col: i, rep: k });
  });
  return out;
}

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function colLetters(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** "B3" for a cell, by its grid column. */
export function address(t: DataTable, col: number, rep: number, row: number): string | null {
  const i = formulaCols(t).findIndex((c) => c.col === col && c.rep === rep);
  return i < 0 ? null : `${colLetters(i)}${row + 1}`;
}

/** The key a formula is stored under: data set id, or "x" / "xe", then row and replicate. */
export function formulaKey(t: DataTable, col: number, row: number, rep: number): string | null {
  if (col === -1) return `x:${row}:0`;
  if (col === -3) return `xe:${row}:0`;
  const ds = t.datasets[col];
  return ds ? `${ds.id}:${row}:${rep}` : null;
}

function parseKey(t: DataTable, key: string): { col: number; row: number; rep: number } | null {
  const [id, r, k] = key.split(':');
  const row = Number(r);
  const rep = Number(k);
  if (!Number.isInteger(row) || !Number.isInteger(rep)) return null;
  if (id === 'x') return { col: -1, row, rep: 0 };
  if (id === 'xe') return { col: -3, row, rep: 0 };
  const col = t.datasets.findIndex((d) => d.id === id);
  return col < 0 || rep >= t.replicates ? null : { col, row, rep };
}

export function formulaAt(t: DataTable, col: number, row: number, rep: number): string | undefined {
  const k = formulaKey(t, col, row, rep);
  return k ? t.formulas?.[k] : undefined;
}

function cellValue(t: DataTable, col: number, row: number, rep: number): Cell {
  if (col === -1) return t.x[row] ?? null;
  if (col === -3) return t.xErr?.[row] ?? null;
  return t.datasets[col]?.values[row]?.[rep] ?? null;
}

// ---------- Parsing ----------

export type Node =
  | { k: 'num'; v: number }
  | { k: 'ref'; table?: string; c: number; r: number; ca: boolean; ra: boolean }
  | { k: 'range'; table?: string; a: Extract<Node, { k: 'ref' }>; b: Extract<Node, { k: 'ref' }> }
  | { k: 'neg'; e: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; f: string; args: Node[] };

type Tok = { t: 'num'; v: number } | { t: 'ref'; s: string } | { t: 'name'; s: string } | { t: 'sheet'; s: string } | { t: 'op'; s: string };

export class FormulaError extends Error {}

const FUNCS = ['SUM', 'AVERAGE', 'MEAN', 'MEDIAN', 'STDEV', 'SD', 'SEM', 'COUNT', 'MIN', 'MAX', 'LOG', 'LOG10', 'LN', 'EXP', 'SQRT', 'ABS', 'ROUND', 'IF', 'POWER', 'PI'];
export const FUNCTION_NAMES = ['SUM', 'AVERAGE', 'MEDIAN', 'STDEV', 'SEM', 'COUNT', 'MIN', 'MAX', 'LOG', 'LN', 'EXP', 'SQRT', 'ABS', 'ROUND', 'IF', 'POWER', 'PI'];

function tokenize(src: string): Tok[] {
  const s = src.replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0 || s[end + 1] !== '!') throw new FormulaError("A table name in quotes needs a closing quote and then !, like 'My table'!B2");
      out.push({ t: 'sheet', s: s.slice(i + 1, end) });
      i = end + 2;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ t: 'num', v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const word = /^\$?[A-Za-z_][A-Za-z0-9_.]*\$?\d*/.exec(s.slice(i));
    if (word) {
      const w = word[0];
      if (s[i + w.length] === '!') {
        out.push({ t: 'sheet', s: w });
        i += w.length + 1;
        continue;
      }
      if (/^\$?[A-Za-z]{1,3}\$?\d+$/.test(w) && !FUNCS.includes(w.toUpperCase())) out.push({ t: 'ref', s: w });
      else out.push({ t: 'name', s: w.toUpperCase() });
      i += w.length;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>') {
      out.push({ t: 'op', s: two });
      i += 2;
      continue;
    }
    if ('+-*/^(),:<>=;'.includes(ch)) {
      out.push({ t: 'op', s: ch === ';' ? ',' : ch });
      i++;
      continue;
    }
    throw new FormulaError(`“${ch}” can't be used in a formula.`);
  }
  return out;
}

function refNode(s: string, table?: string): Extract<Node, { k: 'ref' }> {
  const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(s)!;
  const r = Number(m[4]) - 1;
  if (r < 0) throw new FormulaError('Rows count from 1.');
  return { k: 'ref', table, c: colIndex(m[2]), r, ca: !!m[1], ra: !!m[3] };
}

const PREC: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '+': 2, '-': 2, '*': 3, '/': 3, '^': 5 };

/** Parse a formula, with or without its leading "=". */
export function parseFormula(src: string): Node {
  const toks = tokenize(src.trim().replace(/^=/, ''));
  let p = 0;
  const peek = () => toks[p];
  const isOp = (s: string) => peek()?.t === 'op' && (peek() as { s: string }).s === s;
  const expect = (s: string) => {
    if (!isOp(s)) throw new FormulaError(s === ')' ? 'A bracket is not closed.' : `Expected “${s}”.`);
    p++;
  };
  const primary = (): Node => {
    const tk = toks[p++];
    if (!tk) throw new FormulaError('The formula ends too soon.');
    if (tk.t === 'num') return { k: 'num', v: tk.v };
    if (tk.t === 'op' && tk.s === '(') {
      const e = expr(0);
      expect(')');
      return e;
    }
    if (tk.t === 'op' && tk.s === '-') return { k: 'neg', e: expr(4) };
    if (tk.t === 'op' && tk.s === '+') return expr(4);
    if (tk.t === 'sheet') {
      const r = toks[p++];
      if (r?.t !== 'ref') throw new FormulaError('After a table name and !, give a cell such as B2.');
      return refOrRange(r.s, tk.s);
    }
    if (tk.t === 'ref') return refOrRange(tk.s);
    if (tk.t === 'name') {
      if (!FUNCS.includes(tk.s)) throw new FormulaError(`${tk.s} isn't a function LDGraph knows. Try ${FUNCTION_NAMES.join(', ')}.`);
      if (tk.s === 'PI' && !isOp('(')) return { k: 'num', v: Math.PI };
      expect('(');
      const args: Node[] = [];
      if (!isOp(')')) {
        args.push(expr(0));
        while (isOp(',')) {
          p++;
          args.push(expr(0));
        }
      }
      expect(')');
      return { k: 'call', f: tk.s, args };
    }
    throw new FormulaError(`Didn't expect “${tk.t === 'op' ? tk.s : ''}” here.`);
  };
  const refOrRange = (s: string, table?: string): Node => {
    const a = refNode(s, table);
    if (isOp(':')) {
      p++;
      const n = toks[p++];
      if (n?.t !== 'ref') throw new FormulaError('A range needs two cells, like B1:B10.');
      return { k: 'range', table, a, b: refNode(n.s, table) };
    }
    return a;
  };
  const expr = (min: number): Node => {
    let left = primary();
    for (;;) {
      const tk = peek();
      if (tk?.t !== 'op' || !(tk.s in PREC)) break;
      const prec = PREC[tk.s];
      if (prec < min) break;
      p++;
      // ^ binds to the right; the others to the left.
      const right = expr(tk.s === '^' ? prec : prec + 1);
      left = { k: 'bin', op: tk.s, a: left, b: right };
    }
    return left;
  };
  if (!toks.length) throw new FormulaError('The formula is empty.');
  const out = expr(0);
  if (p < toks.length) throw new FormulaError('Something follows the end of the formula. Check the brackets and commas.');
  return out;
}

// ---------- Evaluating ----------

type Value = number | null | number[];

export interface EvalContext {
  /** The value at a grid column and row of a table (by name, or this table). */
  get: (table: string | undefined, c: number, r: number) => Cell;
  /** Number of lettered columns in a table, to check references. */
  width: (table: string | undefined) => number;
  /** Told when a step can't give a number, so the cell can say why (dividing by zero). */
  issue?: (code: string, why: string) => void;
}

const nums = (vs: Value[]): number[] => vs.flatMap((v) => (Array.isArray(v) ? v : v === null ? [] : [v]));

function scalar(v: Value): number | null {
  if (Array.isArray(v)) {
    if (v.length !== 1) throw new FormulaError('A range can only be used inside a function such as SUM or AVERAGE.');
    return v[0];
  }
  return v;
}

function evalNode(n: Node, ctx: EvalContext): Value {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'ref': {
      if (n.c >= ctx.width(n.table)) throw new FormulaError(`Column ${colLetters(n.c)} isn't in ${n.table ? `“${n.table}”` : 'this table'}.`);
      return ctx.get(n.table, n.c, n.r);
    }
    case 'range': {
      const out: number[] = [];
      const [c0, c1] = [Math.min(n.a.c, n.b.c), Math.max(n.a.c, n.b.c)];
      const [r0, r1] = [Math.min(n.a.r, n.b.r), Math.max(n.a.r, n.b.r)];
      if (c1 >= ctx.width(n.table)) throw new FormulaError(`Column ${colLetters(c1)} isn't in ${n.table ? `“${n.table}”` : 'this table'}.`);
      if ((r1 - r0 + 1) * (c1 - c0 + 1) > 1_000_000) throw new FormulaError('That range is too large.');
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const v = ctx.get(n.table, c, r);
          if (v !== null && Number.isFinite(v)) out.push(v);
        }
      return out;
    }
    case 'neg': {
      const v = scalar(evalNode(n.e, ctx));
      return v === null ? null : -v;
    }
    case 'bin': {
      const a = scalar(evalNode(n.a, ctx));
      const b = scalar(evalNode(n.b, ctx));
      // An empty cell counts as 0 in arithmetic, as in spreadsheets.
      const x = a ?? 0;
      const y = b ?? 0;
      switch (n.op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/':
          if (y === 0) ctx.issue?.('#DIV/0!', 'It divides by zero (or by an empty cell).');
          return y === 0 ? null : x / y;
        case '^': return x ** y;
        case '=': return x === y ? 1 : 0;
        case '<>': return x !== y ? 1 : 0;
        case '<': return x < y ? 1 : 0;
        case '>': return x > y ? 1 : 0;
        case '<=': return x <= y ? 1 : 0;
        case '>=': return x >= y ? 1 : 0;
      }
      return null;
    }
    case 'call':
      return call(n.f, n.args, ctx);
  }
}

function call(f: string, args: Node[], ctx: EvalContext): Value {
  const need = (k: number) => {
    if (args.length !== k) throw new FormulaError(`${f} takes ${k === 1 ? 'one value' : `${k} values`}.`);
  };
  const one = (): number | null => {
    need(1);
    return scalar(evalNode(args[0], ctx));
  };
  const all = () => nums(args.map((a) => evalNode(a, ctx)));
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const sd = (v: number[]) => {
    if (v.length < 2) return null;
    const m = mean(v);
    return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
  };
  switch (f) {
    case 'SUM':
      return all().reduce((s, x) => s + x, 0);
    case 'AVERAGE':
    case 'MEAN': {
      const v = all();
      return v.length ? mean(v) : null;
    }
    case 'MEDIAN': {
      const v = all().sort((a, b) => a - b);
      if (!v.length) return null;
      const h = Math.floor(v.length / 2);
      return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
    }
    case 'STDEV':
    case 'SD':
      return sd(all());
    case 'SEM': {
      const v = all();
      const s = sd(v);
      return s === null ? null : s / Math.sqrt(v.length);
    }
    case 'COUNT':
      return all().length;
    case 'MIN': {
      const v = all();
      return v.length ? Math.min(...v) : null;
    }
    case 'MAX': {
      const v = all();
      return v.length ? Math.max(...v) : null;
    }
    case 'LOG':
    case 'LOG10': {
      if (args.length === 2) {
        const x = scalar(evalNode(args[0], ctx));
        const b = scalar(evalNode(args[1], ctx));
        return x === null || b === null || x <= 0 || b <= 0 || b === 1 ? null : Math.log(x) / Math.log(b);
      }
      const x = one();
      return x === null || x <= 0 ? null : Math.log10(x);
    }
    case 'LN': {
      const x = one();
      return x === null || x <= 0 ? null : Math.log(x);
    }
    case 'EXP': {
      const x = one();
      return x === null ? null : Math.exp(x);
    }
    case 'SQRT': {
      const x = one();
      return x === null || x < 0 ? null : Math.sqrt(x);
    }
    case 'ABS': {
      const x = one();
      return x === null ? null : Math.abs(x);
    }
    case 'ROUND': {
      if (args.length < 1 || args.length > 2) throw new FormulaError('ROUND takes a value and, if you like, the number of decimals.');
      const x = scalar(evalNode(args[0], ctx));
      const d = args[1] ? (scalar(evalNode(args[1], ctx)) ?? 0) : 0;
      if (x === null) return null;
      const m = 10 ** Math.round(d);
      return Math.round(x * m) / m;
    }
    case 'POWER': {
      need(2);
      const x = scalar(evalNode(args[0], ctx));
      const y = scalar(evalNode(args[1], ctx));
      return x === null || y === null ? null : x ** y;
    }
    case 'IF': {
      if (args.length < 2 || args.length > 3) throw new FormulaError('IF takes a test, a value if true and, if you like, a value if false.');
      const c = scalar(evalNode(args[0], ctx));
      if (c) return scalar(evalNode(args[1], ctx));
      return args[2] ? scalar(evalNode(args[2], ctx)) : null;
    }
    case 'PI':
      return Math.PI;
  }
  throw new FormulaError(`${f} isn't a function LDGraph knows.`);
}

/** Evaluate a formula. Errors in the formula throw FormulaError; results that aren't numbers give null. */
export function evaluate(src: string | Node, ctx: EvalContext): number | null {
  const v = scalar(evalNode(typeof src === 'string' ? parseFormula(src) : src, ctx));
  return v === null || !Number.isFinite(v) ? null : +v.toPrecision(15);
}

/** The formula's error message, or null when it parses. */
export function formulaProblem(src: string): string | null {
  try {
    parseFormula(src);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

// ---------- Filling ----------

/** The formula moved by `dr` rows and `dc` columns: references without "$" move with it. */
export function shiftFormula(src: string, dr: number, dc: number): string {
  // Leave text in quotes (table names) alone.
  return src.replace(/('[^']*'!)|(\$?)([A-Za-z]{1,3})(\$?)(\d+)\b(?!\s*\()/g, (m, sheet, ca, letters, ra, digits, offset: number, whole: string) => {
    if (sheet) return m;
    const before = whole[offset - 1];
    // Part of a longer word (a function name or a table name), not a cell.
    if (before && /[A-Za-z0-9_.]/.test(before)) return m;
    if (FUNCS.includes(letters.toUpperCase()) && !digits) return m;
    const c = ca ? colIndex(letters) : colIndex(letters) + dc;
    const r = ra ? Number(digits) : Number(digits) + dr;
    if (c < 0 || r < 1) return '#REF';
    return `${ca}${ca ? letters.toUpperCase() : colLetters(c)}${ra}${r}`;
  });
}

// ---------- Recalculating ----------

function tableByName(p: Project, name: string): DataTable | undefined {
  const n = name.trim().toLowerCase();
  return p.tables.find((t) => t.name.trim().toLowerCase() === n);
}

/**
 * Recompute every formula in the project and write the values into the tables. Formulas
 * that read other formulas settle after a few passes; a loop leaves its cells empty.
 * Returns the same project when nothing changed.
 */
export function recalcProject(p: Project): Project {
  if (!p.tables.some((t) => t.formulas && Object.keys(t.formulas).length)) return p;
  let tables = p.tables;
  const colsOf = new Map<string, FCol[]>();
  const cols = (t: DataTable) => {
    let c = colsOf.get(t.id);
    if (!c) colsOf.set(t.id, (c = formulaCols(t)));
    return c;
  };
  const parsed = new Map<string, Node | Error>();
  const parse = (src: string) => {
    let n = parsed.get(src);
    if (!n) {
      try {
        n = parseFormula(src);
      } catch (e) {
        n = e instanceof Error ? e : new Error(String(e));
      }
      parsed.set(src, n);
    }
    return n;
  };
  const total = tables.reduce((s, t) => s + Object.keys(t.formulas ?? {}).length, 0);
  // Each table's formulas run top to bottom, left to right, and each one reads the values worked
  // out before it in the same pass, so a column filled down with =B1+A2 settles in one pass
  // instead of one pass per row.
  const order = new Map<string, { at: { col: number; row: number; rep: number }; src: string }[]>();
  for (const t of tables) {
    if (!t.formulas) continue;
    const list: { at: { col: number; row: number; rep: number }; src: string }[] = [];
    for (const [key, src] of Object.entries(t.formulas)) {
      const at = parseKey(t, key);
      if (at) list.push({ at, src });
    }
    list.sort((a, b) => a.at.row - b.at.row || a.at.col - b.at.col || a.at.rep - b.at.rep);
    order.set(t.id, list);
  }
  let any = false;
  for (let pass = 0; pass < Math.min(total + 1, 50); pass++) {
    let changed = false;
    const snapshot = { ...p, tables };
    const bad = new Map<string, boolean>();
    /** Tables written in this pass, copied once and then filled in place. */
    const work = new Map<string, DataTable>();
    const live = (tb: DataTable) => work.get(tb.id) ?? tb;
    for (const t of tables) {
      const list = order.get(t.id);
      if (!list) continue;
      for (const { at, src } of list) {
        const node = parse(src);
        let v: Cell = null;
        if (!(node instanceof Error)) {
          const ctx: EvalContext = {
            get: (name, c, r) => {
              const found = name ? tableByName(snapshot, name) : t;
              if (!found) throw new FormulaError(`There is no table called “${name}”.`);
              const tb = live(found);
              const g = cols(tb)[c];
              if (!g) return null;
              const v = cellValue(tb, g.col, r, g.rep);
              // An error in a cell it reads passes on, as in a spreadsheet (#DIV/0! stays #DIV/0!).
              if (v === null) {
                const f = formulaAt(tb, g.col, r, g.rep);
                if (f) {
                  const k = `${tb.id}|${f}`;
                  if (!bad.has(k)) bad.set(k, !!formulaIssue(snapshot, found, f));
                  if (bad.get(k)) throw new FormulaError('A cell it reads has an error.');
                }
              }
              return v;
            },
            width: (name) => {
              const tb = name ? tableByName(snapshot, name) : t;
              if (!tb) throw new FormulaError(`There is no table called “${name}”.`);
              return cols(tb).length;
            },
          };
          try {
            v = evaluate(node, ctx);
          } catch {
            v = null;
          }
        }
        let out = work.get(t.id);
        if (cellValue(out ?? t, at.col, at.row, at.rep) !== v) {
          if (!out) work.set(t.id, (out = copyValues(t)));
          writeValueInPlace(out, at.col, at.row, at.rep, v);
          changed = true;
        }
      }
    }
    if (!changed) break;
    tables = tables.map(live);
    any = true;
  }
  return any ? { ...p, tables } : p;
}

/** A copy of a table whose value arrays can be written in place. */
function copyValues(t: DataTable): DataTable {
  return {
    ...t,
    x: [...t.x],
    ...(t.xErr ? { xErr: [...t.xErr] } : {}),
    datasets: t.datasets.map((d) => ({ ...d, values: d.values.map((r) => [...r]) })),
  };
}

/** Write one value into a table made by copyValues, padding rows as needed. */
function writeValueInPlace(t: DataTable, col: number, row: number, rep: number, v: Cell): void {
  if (col === -3) {
    const xErr = (t.xErr ??= []);
    while (xErr.length <= row) xErr.push(null);
    xErr[row] = v;
    return;
  }
  while (t.x.length <= row) t.x.push(null);
  if (col === -1) {
    t.x[row] = v;
    return;
  }
  const d = t.datasets[col];
  while (d.values.length <= row) d.values.push(Array.from({ length: t.replicates }, () => null as Cell));
  d.values[row][rep] = v;
}

/** Set or clear the formula of one cell. */
export function setFormula(t: DataTable, col: number, row: number, rep: number, src: string | null): DataTable {
  const key = formulaKey(t, col, row, rep);
  if (!key) return t;
  const formulas = { ...(t.formulas ?? {}) };
  if (src) formulas[key] = src.trim().startsWith('=') ? src.trim() : `=${src.trim()}`;
  else delete formulas[key];
  return { ...t, formulas: Object.keys(formulas).length ? formulas : undefined };
}

/** Keep formulas on their rows when rows are inserted, deleted or reordered: `map` gives each old row's new row, or -1. */
export function remapFormulaRows(t: DataTable, map: (row: number) => number): DataTable {
  // Hidden rows and cell notes stay on their rows too.
  t = remapGridRows(t, map);
  if (!t.formulas) return t;
  const formulas: Record<string, string> = {};
  for (const [key, src] of Object.entries(t.formulas)) {
    const [id, r, k] = key.split(':');
    const to = map(Number(r));
    if (to >= 0) formulas[`${id}:${to}:${k}`] = src;
  }
  return { ...t, formulas: Object.keys(formulas).length ? formulas : undefined };
}

/**
 * F4 while typing a formula, as in spreadsheets: the reference at the caret turns
 * A1 → $A$1 → A$1 → $A1 → A1. Returns null when the caret isn't on or just after a reference.
 */
export function cycleRef(src: string, caret: number): { text: string; caret: number } | null {
  const re = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)\b(?!\s*\()/g;
  let best: RegExpExecArray | null = null;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const before = src[m.index - 1];
    if (before && /[A-Za-z0-9_.'!]/.test(before) && before !== '!') continue;
    if (m.index <= caret && caret <= m.index + m[0].length) best = m;
    else if (m.index + m[0].length < caret) best = best && best.index + best[0].length >= caret ? best : m;
  }
  if (!best) return null;
  const [, ca, letters, ra, digits] = best;
  const next = !ca && !ra ? ['$', '$'] : ca && ra ? ['', '$'] : !ca && ra ? ['$', ''] : ['', ''];
  const ref = `${next[0]}${letters.toUpperCase()}${next[1]}${digits}`;
  return { text: src.slice(0, best.index) + ref + src.slice(best.index + best[0].length), caret: best.index + ref.length };
}

/** Why a formula cell has no value, as a spreadsheet error code, and the cell it came from. */
export interface FormulaIssue {
  code: '#DIV/0!' | '#REF!' | '#NAME?' | '#VALUE!' | '#NUM!' | '#ERROR!';
  why: string;
  /** The address of the cell the error came from, when it came through another formula. */
  from?: string;
}

/**
 * Explain a formula that gives no number: #DIV/0! for dividing by zero, #REF! for a reference
 * off the table, #NAME? for an unknown function or table, #NUM! for a result too big or not a
 * number, #VALUE! for other mistakes and #ERROR! when it can't be read. Errors that come from
 * a cell the formula reads say which cell. Null when the formula is fine (or just reads empty cells).
 */
export function formulaIssue(p: Project, t: DataTable, src: string, depth = 0): FormulaIssue | null {
  if (/#REF/i.test(src)) return { code: '#REF!', why: 'A reference points off the table: it was moved above the first row or left of the first column when the formula was copied.' };
  let node: Node;
  try {
    node = parseFormula(src);
  } catch (e) {
    return { code: /isn't a function/.test(String((e as Error).message)) ? '#NAME?' : '#ERROR!', why: (e as Error).message };
  }
  let found: FormulaIssue | null = null;
  const ctx: EvalContext = {
    get: (name, c, r) => {
      const tb = name ? tableByName(p, name) : t;
      if (!tb) throw new FormulaError(`There is no table called “${name}”.`);
      const g = formulaCols(tb)[c];
      if (!g) return null;
      const v = cellValue(tb, g.col, r, g.rep);
      // A formula cell it reads that has an error of its own passes it on.
      if (v === null && !found && depth < 6) {
        const f = formulaAt(tb, g.col, r, g.rep);
        const inner = f ? formulaIssue(p, tb, f, depth + 1) : null;
        if (inner) found = { code: inner.code, why: inner.why, from: inner.from ?? `${name ? `'${name}'!` : ''}${colLetters(c)}${r + 1}` };
      }
      return v;
    },
    width: (name) => {
      const tb = name ? tableByName(p, name) : t;
      if (!tb) throw new FormulaError(`There is no table called “${name}”.`);
      return formulaCols(tb).length;
    },
    issue: (code, why) => {
      if (!found) found = { code: code as FormulaIssue['code'], why };
    },
  };
  let v: Value;
  try {
    v = evalNode(node, ctx);
    if (found) return found;
    const x = scalar(v);
    if (x !== null && !Number.isFinite(x)) return { code: '#NUM!', why: 'The result is too large, or not a number (such as the square root or log of a negative number).' };
    return null;
  } catch (e) {
    if (found) return found;
    const m = String((e as Error).message);
    if (/isn't in/.test(m)) return { code: '#REF!', why: m };
    if (/no table called|isn't a function/.test(m)) return { code: '#NAME?', why: m };
    return { code: '#VALUE!', why: m };
  }
}

/**
 * Whether a click on a cell, while a formula is being typed, should drop that cell's
 * reference in at the caret, as spreadsheets do: the text is a formula and the caret
 * follows "=", an operator, "(", "," or ":" (spaces allowed between).
 */
export function canPoint(text: string, caret: number): boolean {
  if (!text.trimStart().startsWith('=')) return false;
  const before = text.slice(0, caret).trimEnd();
  return /[=(,+\-*/^&<>:;]$/.test(before);
}

/** The reference a pointed range writes: "B2" for one cell, "B2:C5" for more. */
export function pointRef(a: string, b: string): string {
  return a === b ? a : `${a}:${b}`;
}
