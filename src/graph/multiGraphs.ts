/**
 * Data for the graphs of Multiple variables tables that look at many variables at once:
 * scatterplot matrix, parallel coordinates, cell plot, ternary, 3D scatter, contour and maps.
 * Pure functions, shared by the drawings, their text descriptions and tests.
 */
import type { DataTable, MultiPick } from '../model/types';
import { usedRows } from '../model/factory';
import { isExcluded } from '../model/edit';
import { hclust, leafOrder, standardize, type Merge } from '../stats/cluster';

/** The new graph types that read a Multiple variables table as rows of variables. */
export const MULTI_STYLES = ['splom', 'parallel', 'cellplot', 'ternary', 'scatter3d', 'contour', 'map'] as const;
export type MultiStyle = (typeof MULTI_STYLES)[number];
export const isMultiStyle = (s: string): s is MultiStyle => (MULTI_STYLES as readonly string[]).includes(s);

/** A variable's value in a row: a number, or null when empty or excluded. */
export function cell(t: DataTable, c: number, r: number): number | null {
  const d = t.datasets[c];
  const v = d?.values[r]?.[0] ?? null;
  return v === null || isExcluded(d, r, 0) || !Number.isFinite(v) ? null : v;
}

export const varName = (t: DataTable, c: number) => t.datasets[c]?.title || `Variable ${c + 1}`;

/** Variables holding numbers (not text categories). */
export const numberVars = (t: DataTable) => t.datasets.map((d, c) => (d.levels ? -1 : c)).filter((c) => c >= 0);

/** Variables holding text categories. */
export const categoryVars = (t: DataTable) => t.datasets.map((d, c) => (d.levels ? c : -1)).filter((c) => c >= 0);

/** The variables a many-variable graph shows: the picked ones, else every number variable (up to `max`). */
export function pickedVars(t: DataTable, pick: MultiPick | undefined, max = 8): number[] {
  const nums = numberVars(t);
  const chosen = (pick?.vars ?? []).filter((c) => nums.includes(c));
  return (chosen.length ? chosen : nums).slice(0, max);
}

/** How rows are grouped for color: the group variable's label for each row, and the labels in order. */
export function rowGroups(t: DataTable, pick: MultiPick | undefined): { levels: string[]; of: (r: number) => number } | null {
  const g = pick?.group;
  if (g === undefined || g === null || !t.datasets[g]) return null;
  const d = t.datasets[g];
  const rows = usedRows(t);
  const labels: string[] = [];
  const idx = new Map<string, number>();
  const labelOf = (r: number) => {
    const v = cell(t, g, r);
    if (v === null) return null;
    return d.levels ? (d.levels[v - 1] ?? String(v)) : String(v);
  };
  const all: (string | null)[] = [];
  for (let r = 0; r < rows; r++) all.push(labelOf(r));
  const seen = new Set<string>();
  for (const s of all) if (s !== null && !seen.has(s)) (seen.add(s), labels.push(s));
  if (!d.levels && labels.every((s) => Number.isFinite(Number(s)))) labels.sort((a, b) => Number(a) - Number(b));
  labels.forEach((s, i) => idx.set(s, i));
  return { levels: labels, of: (r) => (all[r] === null ? -1 : idx.get(all[r]!)!) };
}

/** Rows with a number in every one of `vars`. */
export function completeRows(t: DataTable, vars: number[]): number[] {
  const out: number[] = [];
  const rows = usedRows(t);
  for (let r = 0; r < rows; r++) if (vars.every((c) => cell(t, c, r) !== null)) out.push(r);
  return out;
}

export function rangeOf(t: DataTable, c: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  const rows = usedRows(t);
  for (let r = 0; r < rows; r++) {
    const v = cell(t, c, r);
    if (v === null) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return [0, 1];
  return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
}

/** Ternary: each row's three parts as shares of their total (0 to 1). Rows with a negative part or a zero total are left out. */
export function ternaryPoints(t: DataTable, a: number, b: number, c: number): { row: number; p: [number, number, number] }[] {
  const out: { row: number; p: [number, number, number] }[] = [];
  for (const r of completeRows(t, [a, b, c])) {
    const v = [cell(t, a, r)!, cell(t, b, r)!, cell(t, c, r)!];
    const s = v[0] + v[1] + v[2];
    if (v.some((x) => x < 0) || !(s > 0)) continue;
    out.push({ row: r, p: [v[0] / s, v[1] / s, v[2] / s] });
  }
  return out;
}

/**
 * Ternary to the page: an equilateral triangle with A at the top, B bottom left and
 * C bottom right, `side` wide, its bottom-left corner at (0, 0) and y going up.
 */
export function ternaryXY(p: [number, number, number], side: number): [number, number] {
  const [a, , c] = p;
  return [side * (c + a / 2), side * a * (Math.sqrt(3) / 2)];
}

/** 3D: rotate a point (each axis scaled to -1..1) by yaw about the vertical axis, then pitch, and project. */
export function project3d(x: number, y: number, z: number, yawDeg: number, pitchDeg: number): { sx: number; sy: number; depth: number } {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  // Z is up; X and Y lie on the floor.
  const x1 = x * Math.cos(yaw) - y * Math.sin(yaw);
  const y1 = x * Math.sin(yaw) + y * Math.cos(yaw);
  const sy = z * Math.cos(pitch) - y1 * Math.sin(pitch);
  const depth = y1 * Math.cos(pitch) + z * Math.sin(pitch);
  return { sx: x1, sy, depth };
}

/**
 * Contour: Z values on a regular grid over X and Y. Rows already on a full grid are used as they
 * are; scattered rows are spread onto a grid by inverse-distance weighting (power 2), the method
 * of Shepard D (1968), "A two-dimensional interpolation function for irregularly-spaced data",
 * Proc. 23rd ACM National Conference, 517-524.
 */
export function contourGrid(t: DataTable, xi: number, yi: number, zi: number, n = 40): { xs: number[]; ys: number[]; z: number[][]; gridded: boolean } | null {
  const rows = completeRows(t, [xi, yi, zi]);
  if (rows.length < 3) return null;
  const px = rows.map((r) => cell(t, xi, r)!);
  const py = rows.map((r) => cell(t, yi, r)!);
  const pz = rows.map((r) => cell(t, zi, r)!);
  const ux = [...new Set(px)].sort((a, b) => a - b);
  const uy = [...new Set(py)].sort((a, b) => a - b);
  if (ux.length < 2 || uy.length < 2) return null;
  // A full grid: every X with every Y once.
  if (ux.length * uy.length === rows.length && ux.length >= 3 && uy.length >= 3) {
    const z = uy.map(() => ux.map(() => NaN));
    rows.forEach((_, k) => (z[uy.indexOf(py[k])][ux.indexOf(px[k])] = pz[k]));
    if (z.every((row) => row.every(Number.isFinite))) return { xs: ux, ys: uy, z, gridded: true };
  }
  const [x0, x1] = [ux[0], ux[ux.length - 1]];
  const [y0, y1] = [uy[0], uy[uy.length - 1]];
  const xs = Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1));
  const ys = Array.from({ length: n }, (_, j) => y0 + ((y1 - y0) * j) / (n - 1));
  // Distances in units of each axis's span, so X and Y count alike.
  const sx = x1 - x0 || 1;
  const sy = y1 - y0 || 1;
  const z = ys.map((gy) =>
    xs.map((gx) => {
      let wsum = 0;
      let zsum = 0;
      for (let k = 0; k < px.length; k++) {
        const d2 = ((px[k] - gx) / sx) ** 2 + ((py[k] - gy) / sy) ** 2;
        if (d2 < 1e-18) return pz[k];
        const w = 1 / d2;
        wsum += w;
        zsum += w * pz[k];
      }
      return zsum / wsum;
    }),
  );
  return { xs, ys, z, gridded: false };
}

/**
 * Marching squares: the polygons where the grid is at or above `level`, as closed rings in grid
 * units (column, row). Saddles are split by the cell's average. Used to fill contour bands.
 */
export function isoBands(z: number[][], level: number): [number, number][][] {
  const ny = z.length;
  const nx = z[0]?.length ?? 0;
  // Pad with -Infinity so every band closes at the edge of the grid.
  const v = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? -Infinity : z[j][i]);
  const segs: [number, number, number, number][] = [];
  const lerp = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && a !== b ? (level - a) / (b - a) : 0.5);
  for (let j = -1; j < ny; j++)
    for (let i = -1; i < nx; i++) {
      const tl = v(i, j);
      const tr = v(i + 1, j);
      const br = v(i + 1, j + 1);
      const bl = v(i, j + 1);
      const code = (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (br >= level ? 2 : 0) | (bl >= level ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const top: [number, number] = [i + lerp(tl, tr), j];
      const right: [number, number] = [i + 1, j + lerp(tr, br)];
      const bottom: [number, number] = [i + lerp(bl, br), j + 1];
      const left: [number, number] = [i, j + lerp(tl, bl)];
      const add = (a: [number, number], b: [number, number]) => segs.push([a[0], a[1], b[0], b[1]]);
      const mid = (tl + tr + br + bl) / 4;
      switch (code) {
        case 1: case 14: add(left, bottom); break;
        case 2: case 13: add(bottom, right); break;
        case 3: case 12: add(left, right); break;
        case 4: case 11: add(top, right); break;
        case 6: case 9: add(top, bottom); break;
        case 7: case 8: add(left, top); break;
        case 5:
          if (mid >= level) { add(left, top); add(bottom, right); } else { add(left, bottom); add(top, right); }
          break;
        case 10:
          if (mid >= level) { add(top, right); add(left, bottom); } else { add(left, top); add(bottom, right); }
          break;
      }
    }
  // Join segments end to end into rings.
  const key = (x: number, y: number) => `${x.toFixed(6)},${y.toFixed(6)}`;
  const byStart = new Map<string, number[]>();
  segs.forEach((s, k) => {
    for (const kk of [key(s[0], s[1]), key(s[2], s[3])]) {
      const l = byStart.get(kk) ?? [];
      l.push(k);
      byStart.set(kk, l);
    }
  });
  const used = new Array(segs.length).fill(false);
  const rings: [number, number][][] = [];
  for (let k = 0; k < segs.length; k++) {
    if (used[k]) continue;
    used[k] = true;
    const ring: [number, number][] = [[segs[k][0], segs[k][1]], [segs[k][2], segs[k][3]]];
    for (;;) {
      const [ex, ey] = ring[ring.length - 1];
      const next = (byStart.get(key(ex, ey)) ?? []).find((m) => !used[m]);
      if (next === undefined) break;
      used[next] = true;
      const s = segs[next];
      ring.push(key(s[0], s[1]) === key(ex, ey) ? [s[2], s[3]] : [s[0], s[1]]);
    }
    // Clip the padding back to the grid.
    rings.push(ring.map(([x, y]) => [Math.min(nx - 1, Math.max(0, x)), Math.min(ny - 1, Math.max(0, y))]));
  }
  return rings;
}

/**
 * Clustered heatmap order: rows with every shown value are clustered (Ward on z-scores), then
 * the incomplete rows follow in table order; variables are clustered the same way on the
 * standardized columns. Trees are over the complete rows and over all shown variables.
 */
export function clusterLayout(t: DataTable, vars: number[]): {
  rowOrder: number[];
  colOrder: number[];
  rowTree: { merges: Merge[]; leaves: number } | null;
  colTree: { merges: Merge[]; leaves: number } | null;
} {
  const rows = usedRows(t);
  const done = completeRows(t, vars);
  const rest = Array.from({ length: rows }, (_, r) => r).filter((r) => !done.includes(r));
  let rowOrder = Array.from({ length: rows }, (_, r) => r);
  let colOrder = vars.slice();
  let rowTree = null;
  let colTree = null;
  if (done.length >= 3) {
    const z = standardize(done.map((r) => vars.map((c) => cell(t, c, r)!)));
    const merges = hclust(z, 'ward');
    rowOrder = [...leafOrder(merges, done.length).map((i) => done[i]), ...rest];
    rowTree = { merges, leaves: done.length };
    if (vars.length >= 3) {
      const cols = vars.map((_, j) => z.map((r) => r[j]));
      const cm = hclust(cols, 'ward');
      colOrder = leafOrder(cm, vars.length).map((j) => vars[j]);
      colTree = { merges: cm, leaves: vars.length };
    }
  }
  return { rowOrder, colOrder, rowTree, colTree };
}

/**
 * SVG path of a dendrogram. `at(i)` is the centre of the i-th leaf in drawing order along the
 * leaf axis; heights run from `base` (leaves) to `tip` (the root). `across` puts the leaves
 * along X (a tree above columns); otherwise along Y (a tree beside rows).
 */
export function dendrogramPath(merges: Merge[], n: number, at: (i: number) => number, base: number, tip: number, across: boolean): string {
  const order = leafOrder(merges, n);
  const pos = new Map<number, number>();
  order.forEach((leaf, i) => pos.set(leaf, at(i)));
  const top = Math.max(...merges.map((m) => m.height), 1e-12);
  const lvl = new Map<number, number>();
  for (let i = 0; i < n; i++) lvl.set(i, base);
  const P = (u: number, v: number) => (across ? `${v.toFixed(2)},${u.toFixed(2)}` : `${u.toFixed(2)},${v.toFixed(2)}`);
  let d = '';
  merges.forEach((m, s) => {
    const id = n + s;
    const h = base + ((tip - base) * m.height) / top;
    const ca = pos.get(m.a)!;
    const cb = pos.get(m.b)!;
    // Leaf axis is v, height axis is u.
    d += `M${P(lvl.get(m.a)!, ca)}L${P(h, ca)}L${P(h, cb)}L${P(lvl.get(m.b)!, cb)}`;
    pos.set(id, (ca + cb) / 2);
    lvl.set(id, h);
  });
  return d;
}
