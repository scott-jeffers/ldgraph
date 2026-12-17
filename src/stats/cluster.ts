/**
 * Cluster analysis of rows (subjects, samples) on several variables.
 *
 * Hierarchical clustering by the nearest-neighbour chain algorithm with Lance-Williams updates
 * (Murtagh F. A survey of recent advances in hierarchical clustering algorithms. Comput J
 * 1983;26:354-9; Müllner D. Modern hierarchical, agglomerative clustering algorithms.
 * arXiv:1109.2378, 2011). Ward's method merges the pair that least increases the within-cluster
 * sum of squares (Ward JH. J Am Stat Assoc 1963;58:236-44); heights are on the Euclidean scale,
 * as in SciPy. k-means by Lloyd's algorithm from k-means++ starts (Arthur D, Vassilvitskii S.
 * Proc. 18th ACM-SIAM SODA 2007:1027-35), best of many starts. Silhouette widths from
 * Rousseeuw PJ. J Comput Appl Math 1987;20:53-65.
 */

export type Linkage = 'ward' | 'average' | 'complete' | 'single';

/** One merge, numbered as SciPy does: leaves 0…n−1, the cluster made at step s is n + s. */
export interface Merge {
  a: number;
  b: number;
  height: number;
  size: number;
}

/** Z-scores of each column (sample SD); a constant column becomes zeros. */
export function standardize(rows: number[][]): number[][] {
  const n = rows.length;
  const p = rows[0]?.length ?? 0;
  const mean = Array.from({ length: p }, (_, j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const sd = Array.from({ length: p }, (_, j) => Math.sqrt(rows.reduce((s, r) => s + (r[j] - mean[j]) ** 2, 0) / Math.max(1, n - 1)));
  return rows.map((r) => r.map((v, j) => (sd[j] > 0 ? (v - mean[j]) / sd[j] : 0)));
}

const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, j) => s + (v - b[j]) ** 2, 0));

/** Agglomerative clustering. Returns n − 1 merges sorted by height. */
export function hclust(rows: number[][], method: Linkage = 'ward'): Merge[] {
  const n = rows.length;
  if (n < 2) throw new Error('Clustering needs at least two rows.');
  // Condensed distances in a full Float64Array (n ≤ a few thousand).
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = dist(rows[i], rows[j]);
      D[i * n + j] = d;
      D[j * n + i] = d;
    }
  const size = new Array<number>(n).fill(1);
  const active = new Array<boolean>(n).fill(true);
  const raw: { a: number; b: number; height: number }[] = [];
  const chain: number[] = [];
  let remaining = n;
  const get = (i: number, j: number) => D[i * n + j];
  while (remaining > 1) {
    if (!chain.length) chain.push(active.indexOf(true));
    for (;;) {
      const x = chain[chain.length - 1];
      const prev = chain.length > 1 ? chain[chain.length - 2] : -1;
      // Nearest active neighbour of x; prefer the previous chain element on ties so the chain ends.
      let best = prev;
      let bd = prev >= 0 ? get(x, prev) : Infinity;
      for (let y = 0; y < n; y++) {
        if (!active[y] || y === x) continue;
        const d = get(x, y);
        if (d < bd) {
          bd = d;
          best = y;
        }
      }
      if (best === prev) break;
      chain.push(best);
    }
    const b = chain.pop()!;
    const a = chain.pop()!;
    const dab = get(a, b);
    const na = size[a];
    const nb = size[b];
    // Merge b into a (a keeps the slot); update distances by Lance-Williams.
    for (let k = 0; k < n; k++) {
      if (!active[k] || k === a || k === b) continue;
      const dak = get(a, k);
      const dbk = get(b, k);
      let d: number;
      if (method === 'single') d = Math.min(dak, dbk);
      else if (method === 'complete') d = Math.max(dak, dbk);
      else if (method === 'average') d = (na * dak + nb * dbk) / (na + nb);
      else {
        const nk = size[k];
        const T = na + nb + nk;
        d = Math.sqrt(Math.max(0, ((na + nk) * dak * dak + (nb + nk) * dbk * dbk - nk * dab * dab) / T));
      }
      D[a * n + k] = d;
      D[k * n + a] = d;
    }
    active[b] = false;
    size[a] = na + nb;
    raw.push({ a, b, height: dab });
    remaining--;
  }
  // Sort by height (stable), then relabel with union-find so cluster ids follow SciPy.
  const order = raw.map((_, i) => i).sort((x, y) => raw[x].height - raw[y].height || x - y);
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const label = Array.from({ length: n }, (_, i) => i);
  const csize = new Array<number>(n).fill(1);
  return order.map((s, step) => {
    const ra = find(raw[s].a);
    const rb = find(raw[s].b);
    const la = label[ra];
    const lb = label[rb];
    const sz = csize[ra] + csize[rb];
    parent[rb] = ra;
    label[ra] = n + step;
    csize[ra] = sz;
    return { a: Math.min(la, lb), b: Math.max(la, lb), height: raw[s].height, size: sz };
  });
}

/** Leaf order of the dendrogram (left child first), as SciPy's leaves_list. */
export function leafOrder(merges: Merge[], n: number): number[] {
  if (n === 1) return [0];
  const out: number[] = [];
  const stack = [n + merges.length - 1];
  while (stack.length) {
    const c = stack.pop()!;
    if (c < n) out.push(c);
    else {
      const m = merges[c - n];
      stack.push(m.b, m.a);
    }
  }
  return out;
}

/** Cut the tree into k clusters. Labels 1…k, numbered in order of each cluster's first row. */
export function cutTree(merges: Merge[], n: number, k: number): number[] {
  const parent = Array.from({ length: 2 * n - 1 }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let s = 0; s < n - k; s++) {
    const m = merges[s];
    parent[find(m.a)] = n + s;
    parent[find(m.b)] = n + s;
  }
  return relabel(Array.from({ length: n }, (_, i) => find(i)));
}

/** Labels renumbered 1…k by first appearance. */
export function relabel(labels: number[]): number[] {
  const map = new Map<number, number>();
  return labels.map((l) => {
    if (!map.has(l)) map.set(l, map.size + 1);
    return map.get(l)!;
  });
}

/** Small seeded generator (mulberry32) so k-means gives the same answer every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sq = (a: number[], b: number[]) => a.reduce((s, v, j) => s + (v - b[j]) ** 2, 0);

export interface KMeansResult {
  labels: number[];
  centers: number[][];
  sizes: number[];
  withinSS: number[];
  totalWithinSS: number;
  totalSS: number;
  iterations: number;
}

/** k-means: best of `starts` runs from k-means++ seeds. Labels 1…k by first appearance. */
export function kmeans(rows: number[][], k: number, starts = 100, seed = 1): KMeansResult {
  const n = rows.length;
  const p = rows[0].length;
  if (k < 1 || k > n) throw new Error(`k must be between 1 and the number of rows (${n}).`);
  const rand = rng(seed);
  const mean = Array.from({ length: p }, (_, j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const totalSS = rows.reduce((s, r) => s + sq(r, mean), 0);
  let best: { labels: number[]; centers: number[][]; inertia: number; it: number } | null = null;
  for (let s = 0; s < starts; s++) {
    // k-means++ seeding.
    const centers: number[][] = [rows[Math.floor(rand() * n)].slice()];
    const d2 = rows.map((r) => sq(r, centers[0]));
    while (centers.length < k) {
      const tot = d2.reduce((a, b) => a + b, 0);
      let pick = 0;
      if (tot > 0) {
        let u = rand() * tot;
        for (pick = 0; pick < n - 1; pick++) {
          u -= d2[pick];
          if (u <= 0) break;
        }
      } else pick = Math.floor(rand() * n);
      centers.push(rows[pick].slice());
      rows.forEach((r, i) => (d2[i] = Math.min(d2[i], sq(r, centers[centers.length - 1]))));
    }
    let labels = new Array<number>(n).fill(-1);
    let it = 0;
    for (; it < 300; it++) {
      let changed = false;
      const next = rows.map((r) => {
        let bi = 0;
        let bd = Infinity;
        centers.forEach((c, j) => {
          const d = sq(r, c);
          if (d < bd - 1e-12) {
            bd = d;
            bi = j;
          }
        });
        return bi;
      });
      next.forEach((l, i) => l !== labels[i] && (changed = true));
      labels = next;
      for (let j = 0; j < k; j++) {
        const members = rows.filter((_, i) => labels[i] === j);
        if (members.length) centers[j] = Array.from({ length: p }, (_, q) => members.reduce((u, r) => u + r[q], 0) / members.length);
      }
      if (!changed) break;
    }
    // Hartigan's single-point moves: leave Lloyd's local minimum when moving one row lowers the total.
    const cnt = centers.map((_, j) => labels.filter((l) => l === j).length);
    for (let pass = 0; pass < 100; pass++) {
      let moved = false;
      for (let i = 0; i < n; i++) {
        const A = labels[i];
        if (cnt[A] < 2) continue;
        const loss = (cnt[A] / (cnt[A] - 1)) * sq(rows[i], centers[A]);
        let bestB = -1;
        let gain = 0;
        for (let B = 0; B < k; B++) {
          if (B === A) continue;
          const add = (cnt[B] / (cnt[B] + 1)) * sq(rows[i], centers[B]);
          if (loss - add > gain + 1e-12) {
            gain = loss - add;
            bestB = B;
          }
        }
        if (bestB < 0) continue;
        const x = rows[i];
        centers[A] = centers[A].map((c, q) => (c * cnt[A] - x[q]) / (cnt[A] - 1));
        centers[bestB] = centers[bestB].map((c, q) => (c * cnt[bestB] + x[q]) / (cnt[bestB] + 1));
        cnt[A]--;
        cnt[bestB]++;
        labels[i] = bestB;
        moved = true;
      }
      if (!moved) break;
    }
    const inertia = rows.reduce((u, r, i) => u + sq(r, centers[labels[i]]), 0);
    if (!best || inertia < best.inertia - 1e-9) best = { labels, centers: centers.map((c) => c.slice()), inertia, it: it + 1 };
  }
  const b = best!;
  // Renumber clusters 1…k by first appearance, carrying the centers along.
  const order: number[] = [];
  b.labels.forEach((l) => !order.includes(l) && order.push(l));
  for (let j = 0; j < k; j++) if (!order.includes(j)) order.push(j);
  const labels = b.labels.map((l) => order.indexOf(l) + 1);
  const centers = order.map((j) => b.centers[j]);
  const sizes = centers.map((_, j) => labels.filter((l) => l === j + 1).length);
  const withinSS = centers.map((c, j) => rows.reduce((u, r, i) => u + (labels[i] === j + 1 ? sq(r, c) : 0), 0));
  return { labels, centers, sizes, withinSS, totalWithinSS: withinSS.reduce((u, v) => u + v, 0), totalSS, iterations: b.it };
}

/** Mean silhouette width of a labelling (Euclidean). Rows alone in their cluster score 0. */
export function silhouette(rows: number[][], labels: number[]): number {
  const n = rows.length;
  const ks = [...new Set(labels)];
  if (ks.length < 2 || ks.length >= n) return NaN;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const sums = new Map<number, { s: number; c: number }>();
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const e = sums.get(labels[j]) ?? { s: 0, c: 0 };
      e.s += dist(rows[i], rows[j]);
      e.c++;
      sums.set(labels[j], e);
    }
    const own = sums.get(labels[i]);
    if (!own || own.c === 0) continue;
    const a = own.s / own.c;
    let b = Infinity;
    for (const [l, e] of sums) if (l !== labels[i]) b = Math.min(b, e.s / e.c);
    total += (b - a) / Math.max(a, b);
  }
  return total / n;
}
