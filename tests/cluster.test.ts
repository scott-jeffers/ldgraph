import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { cutTree, hclust, kmeans, leafOrder, silhouette, standardize, type Linkage } from '../src/stats/cluster';

const X = (ref as any).cluster_data as number[][];
const data = { raw: X, std: standardize(X) };

describe('cluster analysis matches SciPy and scikit-learn', () => {
  for (const name of ['raw', 'std'] as const) {
    const R = (ref as any).cluster[name];
    for (const m of ['ward', 'average', 'complete', 'single'] as Linkage[]) {
      it(`${name} ${m} linkage`, () => {
        const merges = hclust(data[name], m);
        merges.forEach((g, s) => {
          const [a, b, h, size] = R[m].merges[s];
          expect(g.a).toBe(a);
          expect(g.b).toBe(b);
          expect(g.height).toBeCloseTo(h, 10);
          expect(g.size).toBe(size);
        });
        expect(leafOrder(merges, X.length)).toEqual(R[m].leaves);
        expect(cutTree(merges, X.length, 3)).toEqual(R[m].cut3);
        expect(cutTree(merges, X.length, 4)).toEqual(R[m].cut4);
      });
    }
    it(`${name} k-means and silhouette`, () => {
      for (const k of [2, 3, 4, 5]) {
        const r = kmeans(data[name], k);
        const K = R.kmeans[String(k)];
        expect(r.totalWithinSS).toBeCloseTo(K.inertia, 8);
        expect(r.labels).toEqual(K.labels);
        expect(silhouette(data[name], r.labels)).toBeCloseTo(K.silhouette, 10);
        expect(r.sizes.reduce((a, b) => a + b, 0)).toBe(X.length);
      }
    });
  }
  it('standardizes with the sample SD', () => {
    const z = standardize([[1], [2], [3]]);
    expect(z.map((r) => r[0])).toEqual([-1, 0, 1]);
  });
});

import { clusterLayout, dendrogramPath } from '../src/graph/multiGraphs';
import { newTable } from '../src/model/factory';

describe('clustered heatmap layout', () => {
  it('orders rows by the Ward tree and leaves incomplete rows at the end', () => {
    const t = newTable('multi', 'T', { datasets: 3, rows: 6 });
    const rows = [[1, 1, 1], [10, 10, 10], [1.2, 0.9, 1.1], [9.5, 10.2, 9.9], [null, 2, 3], [1.1, 1.2, 0.8]];
    rows.forEach((r, i) => r.forEach((v, j) => (t.datasets[j].values[i][0] = v)));
    const lay = clusterLayout(t, [0, 1, 2]);
    expect(lay.rowOrder.at(-1)).toBe(4);
    const lowFirst = lay.rowOrder.slice(0, 5);
    const lows = [0, 2, 5];
    const pos = lows.map((r) => lowFirst.indexOf(r));
    // The three low rows sit together.
    expect(Math.max(...pos) - Math.min(...pos)).toBe(2);
    expect(lay.rowTree!.leaves).toBe(5);
    expect(dendrogramPath(lay.rowTree!.merges, 5, (i) => i * 10, 100, 0, false)).toMatch(/^M100\.00,/);
  });
});
