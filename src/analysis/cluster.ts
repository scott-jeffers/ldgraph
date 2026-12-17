/** Cluster analysis on a Multiple variables table: groups rows (subjects, samples) that are alike. */
import type { Analysis, DataTable } from "../model/types";
import { fmt } from "../stats/format";
import { cutTree, hclust, kmeans, silhouette, standardize, type Linkage } from "../stats/cluster";
import { label, type AnalysisOutput, type KVRow } from "./output";

const LINKAGE: Record<Linkage, string> = {
  ward: "Ward's minimum variance",
  average: "Average linkage (UPGMA)",
  complete: "Complete linkage",
  single: "Single linkage",
};

export function clusterAnalysis(a: Analysis, t: DataTable, idx: number[]): AnalysisOutput {
  const vars = idx.filter((i) => !t.datasets[i].levels);
  if (vars.length < 1) throw new Error("Choose at least one number variable.");
  const n = Math.max(...vars.map((i) => t.datasets[i].values.length));
  const rows: number[][] = [];
  const rowNo: number[] = [];
  let dropped = 0;
  for (let r = 0; r < n; r++) {
    const v = vars.map((i) => t.datasets[i].values[r]?.[0]);
    if (v.every((u) => u == null)) continue;
    if (v.some((u) => u == null || !Number.isFinite(u))) {
      dropped++;
      continue;
    }
    rows.push(v as number[]);
    rowNo.push(r);
  }
  if (rows.length < 3) throw new Error("Clustering needs at least three complete rows.");
  const std = a.options.clusterStandardize ?? true;
  const X = std ? standardize(rows) : rows;
  const method = a.options.clusterMethod ?? "hierarchical";
  const link: Linkage = a.options.linkage ?? "ward";
  const merges = method === "hierarchical" ? hclust(X, link) : null;
  const maxK = Math.min(10, rows.length - 1);
  const labelsFor = (k: number) => (merges ? cutTree(merges, X.length, k) : kmeans(X, k).labels);
  const scan = Array.from({ length: maxK - 1 }, (_, q) => {
    const k = q + 2;
    const labels = labelsFor(k);
    const within = withinSS(X, labels);
    return { k, labels, within, sil: silhouette(X, labels) };
  });
  const total = withinSS(X, X.map(() => 1));
  const auto = scan.reduce((b, s) => (s.sil > b.sil + 1e-12 ? s : b), scan[0]);
  const kOpt = a.options.clusterK;
  const k = kOpt && kOpt >= 2 ? Math.min(kOpt, rows.length - 1) : auto.k;
  const chosen = scan.find((s) => s.k === k)!;
  const labels = chosen.labels;
  const names = vars.map((i) => label(t, i));
  const rowName = (r: number) => t.rowTitles?.[r] || `Row ${r + 1}`;

  const clusters: KVRow[] = [
    { label: "Cluster", section: true, values: ["n", ...names] },
    ...Array.from({ length: k }, (_, c) => {
      const members = rows.filter((_, i) => labels[i] === c + 1);
      return {
        label: `Cluster ${c + 1}`,
        values: [String(members.length), ...names.map((_, j) => fmt(members.reduce((s, r) => s + r[j], 0) / members.length))],
      };
    }),
    { label: "All rows", values: [String(rows.length), ...names.map((_, j) => fmt(rows.reduce((s, r) => s + r[j], 0) / rows.length))] },
  ];
  const members: KVRow[] = [
    { label: "Row", section: true, values: ["Cluster"] },
    ...rowNo.map((r, i) => ({ label: rowName(r), values: [String(labels[i])] })),
  ];
  const choose: KVRow[] = [
    { label: "Number of clusters", section: true, values: ["Within-cluster SS", "Variance explained", "Mean silhouette width", ""] },
    ...scan.map((s) => ({
      label: String(s.k),
      values: [fmt(s.within), `${fmt(100 * (1 - s.within / total))}%`, fmt(s.sil), s.k === k ? (kOpt ? "Chosen" : "Best silhouette") : ""],
    })),
  ];
  const info: KVRow[] = [
    { label: "Result", section: true },
    { label: "Clusters", value: String(k) },
    { label: "Mean silhouette width", value: fmt(chosen.sil) },
    { label: "Variance explained by the clusters", value: `${fmt(100 * (1 - chosen.within / total))}%` },
    { label: "Method", section: true },
    { label: "Method", value: method === "hierarchical" ? LINKAGE[link] : "k-means (best of 100 k-means++ starts)" },
    { label: "Distance", value: "Euclidean" },
    { label: "Variables", value: std ? "Standardized (mean 0, SD 1)" : "Original units" },
    { label: "Number of clusters chosen by", value: kOpt ? "You" : "Largest mean silhouette width" },
    { label: "Data", section: true },
    { label: "Rows analyzed", value: String(rows.length) },
    { label: "Rows left out (a blank value)", value: String(dropped) },
  ];
  const silWords = chosen.sil > 0.7 ? "strong" : chosen.sil > 0.5 ? "reasonable" : chosen.sil > 0.25 ? "weak" : "no substantial";
  return {
    tabs: [
      { name: "Clusters", rows: clusters, columns: Array(names.length + 1).fill("") },
      { name: "Membership", rows: members, columns: [""] },
      { name: "Choosing the number of clusters", rows: choose, columns: Array(4).fill("") },
      { name: "Summary", rows: info },
    ],
    summary: `${rows.length} rows form ${k} clusters (mean silhouette width ${fmt(chosen.sil)}: ${silWords} structure).`,
  };
}

function withinSS(X: number[][], labels: number[]) {
  const groups = new Map<number, number[][]>();
  X.forEach((r, i) => groups.set(labels[i], [...(groups.get(labels[i]) ?? []), r]));
  let w = 0;
  for (const g of groups.values()) {
    const m = g[0].map((_, j) => g.reduce((s, r) => s + r[j], 0) / g.length);
    w += g.reduce((s, r) => s + r.reduce((u, v, j) => u + (v - m[j]) ** 2, 0), 0);
  }
  return w;
}
