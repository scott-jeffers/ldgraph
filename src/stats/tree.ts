/**
 * Classification and regression trees (CART; Breiman, Friedman, Olshen & Stone, Classification
 * and Regression Trees, 1984). Each split is the binary split X ≤ c that most reduces the weighted
 * Gini impurity (classification) or the squared error (regression), with c halfway between
 * neighbouring distinct values. Growth stops at the maximum depth, when a node is pure, or when no
 * split leaves the minimum number of rows on both sides. Variable importance is the total impurity
 * decrease a variable brings, scaled to sum to 1. Cross-validation uses k folds dealt row by row.
 */
export interface TreeNode {
  n: number;
  /** Class counts (classification) or mean (regression). */
  counts?: number[];
  value: number;
  impurity: number;
  split?: { variable: number; threshold: number; left: TreeNode; right: TreeNode };
}

export interface TreeOptions {
  maxDepth: number;
  minLeaf: number;
}

export interface TreeResult {
  kind: 'classification' | 'regression';
  root: TreeNode;
  vars: string[];
  classes: string[];
  importance: number[];
  leaves: number;
  depth: number;
  predicted: number[];
  /** Training accuracy (classification) or R² (regression). */
  trainScore: number;
  cvScore: number;
  folds: number;
  confusion?: number[][];
}

function impurityOf(y: number[], idx: number[], k: number, cls: boolean): { imp: number; value: number; counts?: number[] } {
  const n = idx.length;
  if (cls) {
    const c = new Array<number>(k).fill(0);
    for (const i of idx) c[y[i]]++;
    const imp = 1 - c.reduce((s, v) => s + (v / n) ** 2, 0);
    let best = 0;
    c.forEach((v, j) => v > c[best] && (best = j));
    return { imp, value: best, counts: c };
  }
  const m = idx.reduce((s, i) => s + y[i], 0) / n;
  return { imp: idx.reduce((s, i) => s + (y[i] - m) ** 2, 0) / n, value: m };
}

export function growTree(X: number[][], y: number[], k: number, cls: boolean, opt: TreeOptions, rows?: number[]): { root: TreeNode; gain: number[] } {
  const p = X[0].length;
  const gain = new Array<number>(p).fill(0);
  const N = (rows ?? X.map((_, i) => i)).length;
  const build = (idx: number[], depth: number): TreeNode => {
    const { imp, value, counts } = impurityOf(y, idx, k, cls);
    const node: TreeNode = { n: idx.length, value, impurity: imp, counts };
    if (depth >= opt.maxDepth || imp <= 1e-12 || idx.length < 2 * opt.minLeaf) return node;
    let best = { score: imp * idx.length - 1e-9, v: -1, c: 0 };
    for (let v = 0; v < p; v++) {
      const sorted = [...idx].sort((a, b) => X[a][v] - X[b][v]);
      const n = sorted.length;
      // Running sums for the left side.
      const cl = new Array<number>(k).fill(0);
      const cr = new Array<number>(k).fill(0);
      let sl = 0;
      let sl2 = 0;
      let sr = 0;
      let sr2 = 0;
      for (const i of sorted) {
        if (cls) cr[y[i]]++;
        else {
          sr += y[i];
          sr2 += y[i] * y[i];
        }
      }
      for (let j = 0; j < n - 1; j++) {
        const i = sorted[j];
        if (cls) {
          cl[y[i]]++;
          cr[y[i]]--;
        } else {
          sl += y[i];
          sl2 += y[i] * y[i];
          sr -= y[i];
          sr2 -= y[i] * y[i];
        }
        const nl = j + 1;
        const nr = n - nl;
        if (nl < opt.minLeaf || nr < opt.minLeaf) continue;
        if (X[sorted[j + 1]][v] <= X[i][v] + 1e-12 * Math.max(1, Math.abs(X[i][v]))) continue;
        let score: number;
        if (cls) {
          const gl = 1 - cl.reduce((s, c) => s + (c / nl) ** 2, 0);
          const gr = 1 - cr.reduce((s, c) => s + (c / nr) ** 2, 0);
          score = nl * gl + nr * gr;
        } else score = sl2 - (sl * sl) / nl + (sr2 - (sr * sr) / nr);
        if (score < best.score - 1e-12) best = { score, v, c: (X[i][v] + X[sorted[j + 1]][v]) / 2 };
      }
    }
    if (best.v < 0) return node;
    const L = idx.filter((i) => X[i][best.v] <= best.c);
    const R = idx.filter((i) => X[i][best.v] > best.c);
    gain[best.v] += (imp * idx.length - best.score) / N;
    node.split = { variable: best.v, threshold: best.c, left: build(L, depth + 1), right: build(R, depth + 1) };
    return node;
  };
  return { root: build(rows ?? X.map((_, i) => i), 0), gain };
}

export function predictTree(node: TreeNode, x: number[]): number {
  let t = node;
  while (t.split) t = x[t.split.variable] <= t.split.threshold ? t.split.left : t.split.right;
  return t.value;
}

function shape(t: TreeNode): { leaves: number; depth: number } {
  if (!t.split) return { leaves: 1, depth: 0 };
  const a = shape(t.split.left);
  const b = shape(t.split.right);
  return { leaves: a.leaves + b.leaves, depth: 1 + Math.max(a.depth, b.depth) };
}

/** y holds class indices (classification, with class names) or numbers (regression). */
export function decisionTree(X: number[][], y: number[], vars: string[], classes: string[] | null, opt: TreeOptions, folds = 10): TreeResult {
  const n = X.length;
  const cls = classes != null;
  const k = classes?.length ?? 0;
  if (n < 2 * opt.minLeaf) throw new Error(`A tree needs at least ${2 * opt.minLeaf} rows with these settings.`);
  const { root, gain } = growTree(X, y, k, cls, opt);
  const tot = gain.reduce((a, b) => a + b, 0);
  const importance = gain.map((g) => (tot > 0 ? g / tot : 0));
  const predicted = X.map((x) => predictTree(root, x));
  const score = (pred: number[], idx: number[]) => {
    if (cls) return idx.filter((i, j) => pred[j] === y[i]).length / idx.length;
    const m = idx.reduce((s, i) => s + y[i], 0) / idx.length;
    const ss = idx.reduce((s, i) => s + (y[i] - m) ** 2, 0);
    return 1 - idx.reduce((s, i, j) => s + (y[i] - pred[j]) ** 2, 0) / ss;
  };
  const all = X.map((_, i) => i);
  const kf = Math.max(2, Math.min(folds, n));
  const cvPred = new Array<number>(n).fill(0);
  for (let f = 0; f < kf; f++) {
    const test = all.filter((i) => i % kf === f);
    const train = all.filter((i) => i % kf !== f);
    if (train.length < 2 * opt.minLeaf) {
      test.forEach((i) => (cvPred[i] = predictTree(root, X[i])));
      continue;
    }
    const t = growTree(X, y, k, cls, opt, train).root;
    test.forEach((i) => (cvPred[i] = predictTree(t, X[i])));
  }
  const sh = shape(root);
  let confusion: number[][] | undefined;
  if (cls) {
    confusion = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    predicted.forEach((p, i) => confusion![y[i]][p]++);
  }
  return {
    kind: cls ? 'classification' : 'regression',
    root,
    vars,
    classes: classes ?? [],
    importance,
    leaves: sh.leaves,
    depth: sh.depth,
    predicted,
    trainScore: score(predicted, all),
    cvScore: score(cvPred, all),
    folds: kf,
    confusion,
  };
}

/** The tree as indented if/else rules. */
export function treeRules(r: TreeResult, fmtNum: (x: number) => string): string[] {
  const out: string[] = [];
  const leaf = (t: TreeNode) =>
    r.kind === 'classification'
      ? `${r.classes[t.value]} (n = ${t.n}; ${t.counts!.map((c, j) => `${r.classes[j]} ${c}`).join(', ')})`
      : `${fmtNum(t.value)} (n = ${t.n})`;
  const walk = (t: TreeNode, depth: number) => {
    const pad = '  '.repeat(depth);
    if (!t.split) {
      out.push(`${pad}→ ${leaf(t)}`);
      return;
    }
    const v = r.vars[t.split.variable];
    out.push(`${pad}if ${v} ≤ ${fmtNum(t.split.threshold)}:`);
    walk(t.split.left, depth + 1);
    out.push(`${pad}else (${v} > ${fmtNum(t.split.threshold)}):`);
    walk(t.split.right, depth + 1);
  };
  walk(r.root, 0);
  return out;
}
