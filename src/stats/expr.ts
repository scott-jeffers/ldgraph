/**
 * A small, safe parser for user-defined curve equations such as
 * "Y = Bottom + (Top - Bottom) / (1 + exp((V50 - X) / Slope))".
 * It compiles to a closure; nothing is evaluated as code. X is the independent variable,
 * every other name that isn't a function or constant is a parameter to fit.
 */

const FUNCS: Record<string, (...a: number[]) => number> = {
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
};
const CONSTS: Record<string, number> = { pi: Math.PI };

type Node = (x: number, p: readonly number[]) => number;

export interface CompiledEquation {
  /** Parameter names in order of first appearance. */
  params: string[];
  f: (x: number, p: readonly number[]) => number;
  /** The right-hand side, tidied. */
  text: string;
}

type Tok = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new Error(`Can't read the number at "${src.slice(i, i + 8)}".`);
      out.push({ k: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      out.push({ k: 'id', v: m[0] });
      i += m[0].length;
    } else if ('+-*/^(),'.includes(c)) {
      out.push({ k: 'op', v: c });
      i++;
    } else if (c === '−') {
      out.push({ k: 'op', v: '-' });
      i++;
    } else if (c === '×' || c === '·') {
      out.push({ k: 'op', v: '*' });
      i++;
    } else throw new Error(`The equation can't contain "${c}".`);
  }
  return out;
}

export function compileEquation(source: string): CompiledEquation {
  let src = source.trim();
  const eq = src.indexOf('=');
  if (eq >= 0) {
    if (!/^\s*y\s*$/i.test(src.slice(0, eq))) throw new Error('Write the equation as Y = …, with only Y on the left.');
    src = src.slice(eq + 1);
  }
  if (!src.trim()) throw new Error('Type an equation, such as Y = A*exp(-K*X) + C.');
  const toks = tokenize(src);
  const params: string[] = [];
  let pos = 0;
  const peek = () => toks[pos];
  const isOp = (v: string) => peek()?.k === 'op' && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`Expected "${v}" in the equation.`);
    pos++;
  };
  const expr = (): Node => {
    let left = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[pos++].v;
      const a = left;
      const b = term();
      left = op === '+' ? (x, p) => a(x, p) + b(x, p) : (x, p) => a(x, p) - b(x, p);
    }
    return left;
  };
  const term = (): Node => {
    let left = unary();
    while (isOp('*') || isOp('/')) {
      const op = toks[pos++].v;
      const a = left;
      const b = unary();
      left = op === '*' ? (x, p) => a(x, p) * b(x, p) : (x, p) => a(x, p) / b(x, p);
    }
    return left;
  };
  const unary = (): Node => {
    if (isOp('-')) {
      pos++;
      const a = unary();
      return (x, p) => -a(x, p);
    }
    if (isOp('+')) {
      pos++;
      return unary();
    }
    return power();
  };
  const power = (): Node => {
    const base = atom();
    if (isOp('^')) {
      pos++;
      const ex = unary();
      return (x, p) => Math.pow(base(x, p), ex(x, p));
    }
    return base;
  };
  const atom = (): Node => {
    const t = peek();
    if (!t) throw new Error('The equation ends too early.');
    if (t.k === 'num') {
      pos++;
      const v = t.v;
      return () => v;
    }
    if (t.k === 'op' && t.v === '(') {
      pos++;
      const e = expr();
      expect(')');
      return e;
    }
    if (t.k === 'id') {
      pos++;
      const name = t.v;
      const fn = FUNCS[name.toLowerCase()];
      if (fn && isOp('(')) {
        pos++;
        const args: Node[] = [expr()];
        while (isOp(',')) {
          pos++;
          args.push(expr());
        }
        expect(')');
        return (x, p) => fn(...args.map((a) => a(x, p)));
      }
      if (name === 'X' || name === 'x') return (x) => x;
      if (name.toLowerCase() in CONSTS) {
        const v = CONSTS[name.toLowerCase()];
        return () => v;
      }
      if (name === 'Y' || name === 'y') throw new Error('Y can only appear on the left of the equals sign.');
      let j = params.indexOf(name);
      if (j < 0) {
        params.push(name);
        j = params.length - 1;
      }
      const idx = j;
      return (_x, p) => p[idx];
    }
    throw new Error(`Unexpected "${t.v}" in the equation.`);
  };
  const root = expr();
  if (pos < toks.length) throw new Error(`Unexpected "${(toks[pos] as { v: unknown }).v}" in the equation.`);
  if (!params.length) throw new Error('The equation needs at least one parameter to fit.');
  return { params, f: root, text: src.trim() };
}
