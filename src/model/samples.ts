import type { DataTable, TableKind } from './types';
import { newTable } from './factory';
import { msg } from '../i18n';

export interface Sample {
  key: string;
  kind: TableKind;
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
    description: msg('Dried plant weight (g) under a control and two treatments. Ten plants each. Try one-way ANOVA.'),
    build: () =>
      columnTable('Plant growth', {
        Control: [4.17, 5.58, 5.18, 6.11, 4.5, 4.61, 5.17, 4.53, 5.33, 5.14],
        'Treatment 1': [4.81, 4.17, 4.41, 3.59, 5.87, 3.83, 6.03, 4.89, 4.32, 4.69],
        'Treatment 2': [6.31, 5.12, 5.54, 5.5, 5.37, 5.29, 4.92, 6.15, 5.8, 5.26],
      }),
  },
  {
    key: 'tabletweight',
    kind: 'column',
    name: 'Tablet weight',
    description: msg('Illustrative data: weight (mg) of five tablets sampled every 15 minutes, 25 samples in time order, with a small shift near the end. Try a control chart with 5 values per subgroup, and specification limits 244 to 256 mg.'),
    build: () => columnTable('Tablet weight', { 'Tablet weight (mg)': [247.7,  250.7,  251.9,  249.0,  247.5,  249.9,  250.9,  252.1,  247.7,  247.5,  251.3,  250.9,  252.9,  251.9,  249.8,  249.5,  254.9,  249.5,  248.5,  247.8,  250.2,  250.3,  249.3,  249.9,  250.5,  251.3,  252.1,  250.4,  246.6,  251.3,  247.3,  249.7,  247.2,  250.0,  248.5,  250.4,  256.3,  249.9,  251.6,  247.5,  249.5,  251.3,  249.8,  250.7,  250.2,  248.1,  251.1,  248.5,  253.6,  249.0,  251.3,  250.0,  251.8,  248.9,  251.9,  249.8,  252.4,  251.2,  250.3,  248.5,  251.5,  250.9,  253.1,  249.3,  251.1,  251.0,  250.5,  250.4,  250.3,  248.9,  248.1,  249.2,  251.1,  252.9,  251.9,  252.0,  251.5,  251.3,  250.3,  251.5,  253.4,  249.4,  248.7,  253.7,  250.5,  251.8,  251.7,  247.8,  254.6,  253.4,  250.3,  251.4,  250.2,  248.3,  249.8,  252.3,  253.7,  252.9,  251.7,  254.2,  250.2,  253.1,  253.7,  251.0,  248.2,  249.9,  252.1,  252.6,  254.5,  249.7,  251.6,  252.8,  251.3,  247.1,  253.1,  256.0,  253.5,  249.9,  250.8,  252.0,  256.3,  252.8,  251.8,  254.6,  251.4] }),
  },
  {
    key: 'sleep',
    kind: 'column',
    name: 'Sleep drug trial',
    description: msg('Extra hours of sleep for ten patients on two drugs. The same patients took both, so try a paired t test.'),
    build: () =>
      columnTable('Sleep drug trial', {
        'Drug 1': [0.7, -1.6, -0.2, -1.2, -0.1, 3.4, 3.7, 0.8, 0.0, 2.0],
        'Drug 2': [1.9, 0.8, 1.1, 0.1, -0.1, 4.4, 5.5, 1.6, 4.6, 3.4],
      }),
  },
  {
    key: 'stability',
    kind: 'xy',
    name: 'Tablet assay stability',
    description: msg('Illustrative data: assay (% of label claim) of three batches stored at 25 °C, tested at 0 to 24 months. Try Stability and shelf life with a lower limit of 95.'),
    build: () => {
      const months = [0,  3,  6,  9,  12,  18,  24];
      const t = newTable('xy', 'Tablet assay stability', { datasets: 3, rows: months.length });
      t.xTitle = 'Months';
      months.forEach((m, i) => (t.x[i] = m));
      const v = [
        [100.6, 101.3, 100.1],
        [100.6, 100.7, 99.6],
        [99.3, 100.4, 98.9],
        [99.6, 100.1, 98.4],
        [98.6, 99.1, 98.0],
        [97.7, 98.3, 97.6],
        [97.5, 96.8, 96.8],
      ];
      ['Batch 1', 'Batch 2', 'Batch 3'].forEach((title, j) => {
        t.datasets[j].title = title;
        v.forEach((row, i) => (t.datasets[j].values[i][0] = row[j]));
      });
      return t;
    },
  },
  {
    key: 'growth',
    kind: 'xy',
    name: 'Bacterial growth',
    description: msg('Optical density over time for two strains, three replicate wells each. Try linear regression.'),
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
  {
    key: 'tooth',
    kind: 'grouped',
    name: 'Tooth growth',
    description: msg('Tooth length in guinea pigs at three vitamin C doses, given as orange juice or ascorbic acid. Ten animals each (Crampton 1947). Try two-way ANOVA.'),
    build: () => {
      const t = newTable('grouped', 'Tooth growth', { datasets: 2, replicates: 10, rows: 3 });
      t.xTitle = 'Dose (mg/day)';
      t.rowTitles = ['0.5', '1', '2'];
      t.datasets[0].title = 'Orange juice';
      t.datasets[0].values = [
        [15.2, 21.5, 17.6, 9.7, 14.5, 10, 8.2, 9.4, 16.5, 9.7],
        [19.7, 23.3, 23.6, 26.4, 20, 25.2, 25.8, 21.2, 14.5, 27.3],
        [25.5, 26.4, 22.4, 24.5, 24.8, 30.9, 26.4, 27.3, 29.4, 23],
      ];
      t.datasets[1].title = 'Ascorbic acid';
      t.datasets[1].values = [
        [4.2, 11.5, 7.3, 5.8, 6.4, 10, 11.2, 11.2, 5.2, 7],
        [16.5, 16.5, 15.2, 17.3, 22.5, 17.3, 13.6, 14.5, 18.8, 15.5],
        [23.6, 18.5, 33.9, 25.5, 26.4, 32.5, 26.7, 21.5, 23.3, 29.5],
      ];
      return t;
    },
  },
  {
    key: 'tooth-summary',
    kind: 'grouped',
    name: 'Tooth growth, as mean, SD and n',
    description: msg('The same guinea pig study entered as summary values, as you might copy them from a paper. Two-way ANOVA matches the raw values, apart from rounding.'),
    build: () => {
      const raw = SAMPLES.find((x) => x.key === 'tooth')!.build();
      const t = newTable('grouped', 'Tooth growth (summary)', { datasets: 2, rows: 3, yFormat: 'sdn' });
      t.xTitle = raw.xTitle;
      t.rowTitles = raw.rowTitles;
      raw.datasets.forEach((d, i) => {
        t.datasets[i].title = d.title;
        // Rounded the way a paper would report them.
        t.datasets[i].values = d.values.map((row) => {
          const v = row.filter((x): x is number => x !== null);
          const m = v.reduce((a, b) => a + b, 0) / v.length;
          const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
          return [+m.toFixed(2), +sd.toFixed(3), v.length];
        });
      });
      return t;
    },
  },
  {
    key: 'aspirin',
    kind: 'contingency',
    name: 'Aspirin and heart attacks',
    description: "Heart attacks among 22,071 doctors given aspirin or placebo (Physicians' Health Study, 1988). Try chi-square or Fisher's exact test.",
    build: () => {
      const t = newTable('contingency', 'Aspirin and heart attacks', { datasets: 2, rows: 2 });
      t.xTitle = 'Treatment';
      t.rowTitles = ['Aspirin', 'Placebo'];
      t.datasets[0].title = 'Heart attack';
      t.datasets[1].title = 'No heart attack';
      t.datasets[0].values = [[104], [189]];
      t.datasets[1].values = [[10933], [10845]];
      return t;
    },
  },
  {
    key: 'aml',
    kind: 'survival',
    name: 'Leukemia remission',
    description: msg('Weeks in remission for 23 patients with acute myelogenous leukemia, with or without maintenance chemotherapy (Embury 1977). Try Kaplan-Meier with log-rank.'),
    build: () => {
      const maintained: [number, number][] = [[9, 1], [13, 1], [13, 0], [18, 1], [23, 1], [28, 0], [31, 1], [34, 1], [45, 0], [48, 1], [161, 0]];
      const non: [number, number][] = [[5, 1], [5, 1], [8, 1], [8, 1], [12, 1], [16, 0], [23, 1], [27, 1], [30, 1], [33, 1], [43, 1], [45, 1]];
      const rows = maintained.length + non.length;
      const t = newTable('survival', 'Leukemia remission', { datasets: 2, rows });
      t.xTitle = 'Weeks';
      t.datasets[0].title = 'Maintained';
      t.datasets[1].title = 'Not maintained';
      maintained.forEach(([w, e], i) => {
        t.x[i] = w;
        t.datasets[0].values[i][0] = e;
      });
      non.forEach(([w, e], i) => {
        t.x[maintained.length + i] = w;
        t.datasets[1].values[maintained.length + i][0] = e;
      });
      return t;
    },
  },
  {
    key: 'diff',
    kind: 'parts',
    name: 'White cell differential',
    description: msg('A typical differential count of 200 white blood cells, as an illustration. Try fraction of total, and the pie chart.'),
    build: () => {
      const t = newTable('parts', 'White cell differential', { datasets: 1, rows: 5 });
      t.xTitle = 'Cell type';
      t.rowTitles = ['Neutrophils', 'Lymphocytes', 'Monocytes', 'Eosinophils', 'Basophils'];
      t.datasets[0].title = 'Cells counted';
      t.datasets[0].values = [[118], [60], [13], [7], [2]];
      return t;
    },
  },
  {
    key: 'iris',
    kind: 'multi',
    name: 'Iris flowers',
    description: "Sepal and petal measurements (cm) of the first ten setosa and ten versicolor flowers in Anderson's iris data. Try a correlation matrix.",
    build: () => {
      const rows = [
        [5.1, 3.5, 1.4, 0.2], [4.9, 3.0, 1.4, 0.2], [4.7, 3.2, 1.3, 0.2], [4.6, 3.1, 1.5, 0.2], [5.0, 3.6, 1.4, 0.2],
        [5.4, 3.9, 1.7, 0.4], [4.6, 3.4, 1.4, 0.3], [5.0, 3.4, 1.5, 0.2], [4.4, 2.9, 1.4, 0.2], [4.9, 3.1, 1.5, 0.1],
        [7.0, 3.2, 4.7, 1.4], [6.4, 3.2, 4.5, 1.5], [6.9, 3.1, 4.9, 1.5], [5.5, 2.3, 4.0, 1.3], [6.5, 2.8, 4.6, 1.5],
        [5.7, 2.8, 4.5, 1.3], [6.3, 3.3, 4.7, 1.6], [4.9, 2.4, 3.3, 1.0], [6.6, 2.9, 4.6, 1.3], [5.2, 2.7, 3.9, 1.4],
      ];
      const t = newTable('multi', 'Iris flowers', { datasets: 4, rows: rows.length });
      ['Sepal length', 'Sepal width', 'Petal length', 'Petal width'].forEach((title, j) => {
        t.datasets[j].title = title;
        rows.forEach((r, i) => (t.datasets[j].values[i][0] = r[j]));
      });
      return t;
    },
  },
  {
    key: 'ames',
    kind: 'multi',
    name: 'Ames test colonies',
    description: msg('Revertant Salmonella colonies on three plates at each of six quinoline doses (Margolin and colleagues, 1981). The counts vary more than Poisson allows. Try Poisson regression with the negative binomial model.'),
    build: () => {
      const doses = [0, 10, 33, 100, 333, 1000];
      const counts = [[15, 21, 29], [16, 18, 21], [16, 26, 33], [27, 41, 60], [33, 38, 41], [20, 27, 42]];
      const rows = doses.flatMap((d, i) => counts[i].map((c) => [c, d, Math.round(Math.log10(d + 10) * 1000) / 1000]));
      const t = newTable('multi', 'Ames test colonies', { datasets: 3, rows: rows.length });
      ['Revertant colonies', 'Dose (µg per plate)', 'log10(Dose + 10)'].forEach((title, j) => {
        t.datasets[j].title = title;
        rows.forEach((r, i) => (t.datasets[j].values[i][0] = r[j]));
      });
      return t;
    },
  },
  {
    key: 'tablets',
    kind: 'multi',
    name: 'Tablet dissolution',
    description: msg("Illustrative data: dissolution at 30 minutes (%) of tablets from three sites with two coatings, and each tablet's hardness (kp). Try the general linear model, with hardness as a covariate."),
    build: () => {
      const rows: [string, string, number, number][] = [
        ['North', 'Film', 6.8, 69.4],
        ['North', 'Film', 9.6, 69.8],
        ['North', 'Film', 6.9, 64.9],
        ['North', 'Film', 6.4, 65.2],
        ['North', 'Film', 11.7, 70.2],
        ['North', 'Film', 8.2, 68.3],
        ['North', 'Sugar', 10.0, 68.3],
        ['North', 'Sugar', 6.8, 61.4],
        ['North', 'Sugar', 10.0, 68.1],
        ['North', 'Sugar', 10.9, 72.7],
        ['South', 'Film', 11.9, 74.4],
        ['South', 'Film', 9.3, 71.9],
        ['South', 'Film', 8.1, 69.3],
        ['South', 'Film', 7.4, 67.1],
        ['South', 'Film', 11.2, 77.1],
        ['South', 'Film', 8.8, 72.1],
        ['South', 'Film', 6.5, 69.5],
        ['South', 'Sugar', 8.6, 67.2],
        ['South', 'Sugar', 10.0, 74.2],
        ['South', 'Sugar', 11.4, 73.2],
        ['South', 'Sugar', 6.2, 62.3],
        ['South', 'Sugar', 8.1, 63.4],
        ['East', 'Film', 11.4, 78.2],
        ['East', 'Film', 8.0, 74.5],
        ['East', 'Film', 7.0, 70.6],
        ['East', 'Film', 8.8, 77.7],
        ['East', 'Film', 6.3, 72.1],
        ['East', 'Film', 11.1, 76.5],
        ['East', 'Film', 7.9, 75.5],
        ['East', 'Film', 6.5, 72.4],
        ['East', 'Sugar', 6.1, 66.4],
        ['East', 'Sugar', 8.8, 71.4],
        ['East', 'Sugar', 10.4, 78.3],
      ];
      const t = newTable('multi', 'Tablet dissolution', { datasets: 4, rows: rows.length });
      ['Dissolution (%)', 'Site', 'Coating', 'Hardness (kp)'].forEach((title, j) => (t.datasets[j].title = title));
      const sites = ['North', 'South', 'East'];
      const coats = ['Film', 'Sugar'];
      t.datasets[1].levels = sites;
      t.datasets[2].levels = coats;
      rows.forEach(([site, coat, h, y], i) => {
        t.datasets[0].values[i][0] = y;
        t.datasets[1].values[i][0] = sites.indexOf(site) + 1;
        t.datasets[2].values[i][0] = coats.indexOf(coat) + 1;
        t.datasets[3].values[i][0] = h;
      });
      return t;
    },
  },
  {
    key: 'gauge',
    kind: 'multi',
    name: 'Gauge study',
    description: msg('Illustrative data: hardness (kp) of ten tablets, each measured three times by three operators. Try Gauge R&R, with a tolerance of 6 kp.'),
    build: () => {
      const rows: [number, string, number][] = [[1, 'A', 6.77],
         [2, 'A', 6.69],
         [3, 'A', 8.61],
         [4, 'A', 5.51],
         [5, 'A', 7.61],
         [6, 'A', 5.46],
         [7, 'A', 9.34],
         [8, 'A', 8.23],
         [9, 'A', 9.42],
         [10, 'A', 7.84],
         [1, 'A', 6.71],
         [2, 'A', 6.63],
         [3, 'A', 8.77],
         [4, 'A', 5.39],
         [5, 'A', 7.77],
         [6, 'A', 5.46],
         [7, 'A', 9.57],
         [8, 'A', 8.22],
         [9, 'A', 9.52],
         [10, 'A', 7.57],
         [1, 'A', 7.06],
         [2, 'A', 6.7],
         [3, 'A', 8.63],
         [4, 'A', 5.93],
         [5, 'A', 7.58],
         [6, 'A', 5.45],
         [7, 'A', 9.33],
         [8, 'A', 8.63],
         [9, 'A', 9.32],
         [10, 'A', 7.01],
         [1, 'B', 7.07],
         [2, 'B', 6.9],
         [3, 'B', 9.02],
         [4, 'B', 5.81],
         [5, 'B', 8.13],
         [6, 'B', 5.82],
         [7, 'B', 9.38],
         [8, 'B', 8.8],
         [9, 'B', 10.01],
         [10, 'B', 7.71],
         [1, 'B', 6.87],
         [2, 'B', 7.12],
         [3, 'B', 9.18],
         [4, 'B', 5.54],
         [5, 'B', 8.01],
         [6, 'B', 5.96],
         [7, 'B', 9.44],
         [8, 'B', 8.51],
         [9, 'B', 9.78],
         [10, 'B', 7.69],
         [1, 'B', 6.95],
         [2, 'B', 6.64],
         [3, 'B', 9.4],
         [4, 'B', 5.77],
         [5, 'B', 7.93],
         [6, 'B', 5.95],
         [7, 'B', 9.52],
         [8, 'B', 8.57],
         [9, 'B', 9.93],
         [10, 'B', 8.11],
         [1, 'C', 6.68],
         [2, 'C', 6.91],
         [3, 'C', 9.01],
         [4, 'C', 5.18],
         [5, 'C', 7.63],
         [6, 'C', 5.54],
         [7, 'C', 8.78],
         [8, 'C', 8.05],
         [9, 'C', 9.6],
         [10, 'C', 7.52],
         [1, 'C', 6.68],
         [2, 'C', 6.28],
         [3, 'C', 9.04],
         [4, 'C', 5.46],
         [5, 'C', 7.86],
         [6, 'C', 5.49],
         [7, 'C', 8.78],
         [8, 'C', 7.84],
         [9, 'C', 9.15],
         [10, 'C', 7.68],
         [1, 'C', 6.43],
         [2, 'C', 6.58],
         [3, 'C', 8.57],
         [4, 'C', 5.46],
         [5, 'C', 7.81],
         [6, 'C', 5.45],
         [7, 'C', 8.86],
         [8, 'C', 7.54],
         [9, 'C', 9.4],
         [10, 'C', 7.38]];
      const t = newTable('multi', 'Gauge study', { datasets: 3, rows: rows.length });
      ['Tablet', 'Operator', 'Hardness (kp)'].forEach((title, j) => (t.datasets[j].title = title));
      const ops = ['A', 'B', 'C'];
      t.datasets[1].levels = ops;
      rows.forEach(([part, op, y], i) => {
        t.datasets[0].values[i][0] = part;
        t.datasets[1].values[i][0] = ops.indexOf(op) + 1;
        t.datasets[2].values[i][0] = y;
      });
      return t;
    },
  },
  {
    key: 'granulation',
    kind: 'multi',
    name: 'Granulation design',
    description: msg('Illustrative data: a face-centred central composite design with three granulation settings (binder, water, mixing time) and two responses, dissolution and tablet hardness. Try Fit a designed experiment, then set goals in the profiler.'),
    build: () => {
      const rows = [
        [1, 18, 3, 35, 4, 82.8, 9.2], [2, 16, 3, 35, 4, 82.2, 8.8], [3, 12, 3, 40, 4, 77.7, 9.8], [4, 19, 3, 35, 4, 83.1, 8.9],
        [5, 8, 4, 40, 6, 68.0, 12.4], [6, 7, 2, 40, 6, 81.7, 8.0], [7, 20, 3, 35, 4, 81.9, 9.2], [8, 4, 4, 40, 2, 67.6, 10.2],
        [9, 15, 3, 35, 4, 82.2, 8.8], [10, 1, 2, 30, 2, 78.9, 5.6], [11, 10, 4, 35, 4, 74.2, 10.9], [12, 6, 4, 30, 6, 77.3, 10.0],
        [13, 17, 3, 35, 4, 82.4, 9.5], [14, 9, 2, 35, 4, 82.3, 7.5], [15, 14, 3, 35, 6, 81.7, 9.3], [16, 3, 2, 40, 2, 76.5, 8.2],
        [17, 2, 4, 30, 2, 73.8, 8.0], [18, 13, 3, 35, 2, 78.5, 8.3], [19, 5, 2, 30, 6, 84.0, 5.6], [20, 11, 3, 30, 4, 81.9, 8.5],
      ];
      const titles = ['Run order', 'Standard order', 'Binder (%)', 'Water (%)', 'Mixing time (min)', 'Dissolution (%)', 'Hardness (kp)'];
      const t = newTable('multi', 'Granulation design', { datasets: titles.length, rows: rows.length });
      titles.forEach((title, j) => {
        t.datasets[j].title = title;
        rows.forEach((r, i) => (t.datasets[j].values[i][0] = r[j]));
      });
      return t;
    },
  },
  {
    key: 'nested',
    kind: 'nested',
    name: 'Cells within animals',
    description: msg('Illustrative data: a measurement from five cells in each of three animals per genotype. Try a nested t test, which treats animals, not cells, as the experimental unit.'),
    build: () => {
      const t = newTable('nested', 'Cells within animals', { datasets: 2, replicates: 3, rows: 5 });
      t.datasets[0].title = 'Wild type';
      t.datasets[1].title = 'Knockout';
      t.datasets[0].values = [
        [21.3, 18.2, 24.1], [19.8, 17.5, 22.9], [22.6, 19.1, 25.3], [20.4, 16.8, 23.6], [21.9, 18.7, 24.8],
      ];
      t.datasets[1].values = [
        [26.1, 22.4, 29.8], [24.7, 21.9, 28.2], [27.3, 23.6, 30.4], [25.2, 20.8, 29.1], [26.8, 22.9, 31.0],
      ];
      return t;
    },
  },
];
