import type { DataTable } from './types';
import { newTable } from './factory';

export interface Sample {
  key: string;
  kind: 'column' | 'xy';
  name: string;
  description: string;
  build: () => DataTable;
}

function columnTable(name: string, cols: Record<string, number[]>): DataTable {
  const titles = Object.keys(cols);
  const rows = Math.max(...titles.map((k) => cols[k].length));
  const t = newTable('column', name, { datasets: titles.length, rows });
  titles.forEach((title, i) => {
    t.datasets[i].title = title;
    cols[title].forEach((v, r) => (t.datasets[i].values[r][0] = v));
  });
  return t;
}

export const SAMPLES: Sample[] = [
  {
    key: 'plant',
    kind: 'column',
    name: 'Plant growth',
    description: 'Dried plant weight (g) under a control and two treatments. Ten plants each. Try one-way ANOVA.',
    build: () =>
      columnTable('Plant growth', {
        Control: [4.17, 5.58, 5.18, 6.11, 4.5, 4.61, 5.17, 4.53, 5.33, 5.14],
        'Treatment 1': [4.81, 4.17, 4.41, 3.59, 5.87, 3.83, 6.03, 4.89, 4.32, 4.69],
        'Treatment 2': [6.31, 5.12, 5.54, 5.5, 5.37, 5.29, 4.92, 6.15, 5.8, 5.26],
      }),
  },
  {
    key: 'sleep',
    kind: 'column',
    name: 'Sleep drug trial',
    description: 'Extra hours of sleep for ten patients on two drugs. The same patients took both, so try a paired t test.',
    build: () =>
      columnTable('Sleep drug trial', {
        'Drug 1': [0.7, -1.6, -0.2, -1.2, -0.1, 3.4, 3.7, 0.8, 0.0, 2.0],
        'Drug 2': [1.9, 0.8, 1.1, 0.1, -0.1, 4.4, 5.5, 1.6, 4.6, 3.4],
      }),
  },
  {
    key: 'growth',
    kind: 'xy',
    name: 'Bacterial growth',
    description: 'Optical density over time for two strains, three replicate wells each. Try linear regression.',
    build: () => {
      const hours = [0, 1, 2, 3, 4, 5, 6, 7];
      const t = newTable('xy', 'Bacterial growth', { datasets: 2, replicates: 3, rows: hours.length });
      t.xTitle = 'Time (h)';
      hours.forEach((h, i) => (t.x[i] = h));
      const wt = [
        [0.05, 0.06, 0.05], [0.12, 0.11, 0.13], [0.21, 0.23, 0.2], [0.33, 0.31, 0.35],
        [0.42, 0.45, 0.41], [0.53, 0.55, 0.51], [0.63, 0.6, 0.65], [0.74, 0.71, 0.76],
      ];
      const mut = [
        [0.05, 0.05, 0.06], [0.08, 0.09, 0.08], [0.13, 0.12, 0.14], [0.17, 0.19, 0.18],
        [0.23, 0.22, 0.24], [0.27, 0.29, 0.28], [0.33, 0.31, 0.32], [0.37, 0.38, 0.36],
      ];
      t.datasets[0].title = 'Wild type';
      t.datasets[0].values = wt;
      t.datasets[1].title = 'ΔlacZ mutant';
      t.datasets[1].values = mut;
      return t;
    },
  },
];
