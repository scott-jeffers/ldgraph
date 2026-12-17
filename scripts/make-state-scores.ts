// Writes public/examples/state_scores.ldgraph: a made-up project of state test scores (one row
// per state and year) with ready-made tables, analyses, graphs and a figure layout, for trying
// LDGraph end to end. Every number comes from the seeded random generator below; no published
// scores or statistics were used. Run: npx -y tsx scripts/make-state-scores.ts
import { writeFileSync } from 'node:fs';
import { buildProject } from '../src/api/build';
import { recalcProject } from '../src/model/formula';
import type { Analysis, DataTable, Layout, Project } from '../src/model/types';

// mulberry32, a small seeded generator, so the file is the same on every run.
let seed = 20261217;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

// The four US Census regions, a public convention.
const REGIONS: Record<string, string[]> = {
  Northeast: ['Connecticut', 'Maine', 'Massachusetts', 'New Hampshire', 'New Jersey', 'New York', 'Pennsylvania', 'Rhode Island', 'Vermont'],
  Midwest: ['Illinois', 'Indiana', 'Iowa', 'Kansas', 'Michigan', 'Minnesota', 'Missouri', 'Nebraska', 'North Dakota', 'Ohio', 'South Dakota', 'Wisconsin'],
  South: ['Alabama', 'Arkansas', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Kentucky', 'Louisiana', 'Maryland', 'Mississippi', 'North Carolina', 'Oklahoma', 'South Carolina', 'Tennessee', 'Texas', 'Virginia', 'West Virginia'],
  West: ['Alaska', 'Arizona', 'California', 'Colorado', 'Hawaii', 'Idaho', 'Montana', 'Nevada', 'New Mexico', 'Oregon', 'Utah', 'Washington', 'Wyoming'],
};
const regionNames = Object.keys(REGIONS);
const states = regionNames.flatMap((r) => REGIONS[r].map((s) => ({ name: s, region: r }))).sort((a, b) => a.name.localeCompare(b.name));
const YEARS = [2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008];

// Each state gets its own made-up character; each year moves a little from it.
const base = states.map((s) => {
  // Share of students taking the test: high in one cluster of states, low in another, as in
  // many voluntary national tests. Drawn at random within each region's tendency.
  const high = ({ Northeast: 0.8, South: 0.45, West: 0.35, Midwest: 0.15 } as Record<string, number>)[s.region] > rand();
  const taking = high ? 45 + 40 * rand() : 4 + 22 * rand();
  return {
    ...s,
    taking,
    spend: 6 + 5 * rand() + (s.region === 'Northeast' ? 2 : 0),
    salary: 38 + 14 * rand() + (s.region === 'Northeast' ? 6 : 0),
    ratio: 13 + 8 * rand(),
    pop: Math.exp(0.5 + 1.2 * normal()),
    skill: 8 * normal(),
  };
});

const rows: { state: string; region: string; year: number; verbal: number; math: number; taking: number; spend: number; salary: number; ratio: number; pop: number }[] = [];
for (const s of base)
  YEARS.forEach((y, k) => {
    const taking = Math.min(95, Math.max(2, s.taking + k * (0.6 + 0.8 * rand()) + 2 * normal()));
    // Scores fall as more students take the test (a wider pool), with a small drift over the years.
    const verbal = 590 - 1.25 * taking + s.skill + 0.4 * k + 6 * normal();
    const math = 600 - 1.15 * taking + 1.1 * s.skill + 1.2 * k + 7 * normal();
    rows.push({
      state: s.name,
      region: s.region,
      year: y,
      verbal: round(verbal),
      math: round(math),
      taking: round(taking, 1),
      spend: round(s.spend * (1 + 0.035 * k) + 0.2 * normal(), 2),
      salary: round(s.salary * (1 + 0.03 * k) + 0.4 * normal(), 1),
      ratio: round(s.ratio - 0.08 * k + 0.3 * normal(), 1),
      pop: round(s.pop * (1 + 0.009 * k), 3),
    });
  });

const stateNames = states.map((s) => s.name);
let n = 0;
const id = (p: string) => `${p}_ss${(++n).toString(36)}`;
const col = (title: string, values: number[], levels?: string[]) => ({ id: id('ds'), title, values: values.map((v) => [v]), ...(levels ? { levels } : {}) });
const table: DataTable = {
  id: 'tbl_statescores',
  name: 'State test scores (synthetic)',
  kind: 'multi',
  replicates: 1,
  xTitle: '',
  x: rows.map(() => null),
  datasets: [
    col('State', rows.map((r) => stateNames.indexOf(r.state) + 1), stateNames),
    col('Region', rows.map((r) => regionNames.indexOf(r.region) + 1), regionNames),
    col('Year', rows.map((r) => r.year)),
    col('Verbal score', rows.map((r) => r.verbal)),
    col('Math score', rows.map((r) => r.math)),
    col('% taking', rows.map((r) => r.taking)),
    col('Spending per pupil ($1000)', rows.map((r) => r.spend)),
    col('Teacher salary ($1000)', rows.map((r) => r.salary)),
    col('Pupils per teacher', rows.map((r) => r.ratio)),
    col('Population (millions)', rows.map((r) => r.pop)),
  ],
} as DataTable;

// Smaller tables cut from the big one, each shaped for one kind of question.
const last = rows.filter((r) => r.year === 2008);
const byRegion = (key: 'verbal' | 'math', year = 2008) => regionNames.map((reg) => ({ title: reg, values: rows.filter((r) => r.year === year && r.region === reg).map((r) => r[key]) }));
const mostStates = Math.max(...regionNames.map((r) => REGIONS[r].length));
const pad = (vs: number[]) => [...vs, ...Array(mostStates - vs.length).fill(null)];
const built = buildProject({
  tables: [
    { name: 'Verbal score by region, 2008', type: 'column', data_sets: byRegion('verbal') },
    {
      name: 'Scores against % taking, 2008',
      type: 'xy',
      x_title: '% of students taking the test',
      x: last.map((r) => r.taking),
      data_sets: [
        { title: 'Verbal score', values: last.map((r) => r.verbal) },
        { title: 'Math score', values: last.map((r) => r.math) },
      ],
    },
    {
      name: 'Math score by region and year',
      type: 'xy',
      x_title: 'Year',
      x: YEARS,
      data_sets: regionNames.map((reg) => ({ title: reg, values: YEARS.map((y) => pad(rows.filter((r) => r.year === y && r.region === reg).map((r) => r.math))) })),
    },
    {
      name: 'Both scores by region, 2008',
      type: 'grouped',
      row_titles: regionNames,
      data_sets: (['verbal', 'math'] as const).map((key) => ({ title: key === 'verbal' ? 'Verbal score' : 'Math score', values: regionNames.map((reg) => pad(last.filter((r) => r.region === reg).map((r) => r[key]))) })),
    },
  ],
  analyses: [
    { table: 0, type: 'anova1', name: 'One-way ANOVA: verbal score by region' },
    { table: 1, type: 'linreg', name: 'Linear regression: scores against % taking' },
    { table: 3, type: 'anova2', name: 'Two-way ANOVA: region and test' },
  ],
  graphs: [
    { table: 0, type: 'dots', title: 'Verbal score by region, 2008', y_title: 'Verbal score', error_bars: 'sd', analysis: 0, options: { yFromZero: false, yMin: 440, yMax: 620 } },
    { table: 1, type: 'points', title: 'More takers, lower scores', y_title: 'Score', analysis: 1 },
    { table: 2, type: 'connected', title: 'Math score over the years', y_title: 'Math score (mean ± SEM)', error_bars: 'sem', analysis: false, options: { xMin: 2000, xMax: 2009, xStep: 2 } },
    { table: 3, type: 'bars-points', title: 'Both scores by region, 2008', y_title: 'Score (mean ± SD)', error_bars: 'sd', analysis: false },
    { table: 0, type: 'box', title: 'Spread of verbal scores by region', y_title: 'Verbal score', analysis: false, options: { yFromZero: false, yMin: 440, yMax: 620 } },
  ],
});

// Analyses of the big table itself: what goes with what, and a model of the math score.
const dsId = (title: string) => table.datasets.find((d) => d.title === title)!.id;
const numeric = ['Verbal score', 'Math score', '% taking', 'Spending per pupil ($1000)', 'Teacher salary ($1000)', 'Pupils per teacher'].map(dsId);
const own: Analysis[] = [
  { id: id('an'), name: 'Descriptive statistics of every measure', type: 'descriptive', tableId: table.id, datasetIds: numeric, options: {} },
  { id: id('an'), name: 'Correlation matrix', type: 'correlation', tableId: table.id, datasetIds: numeric, options: {} },
  {
    id: id('an'),
    name: 'Multiple regression: what predicts the math score',
    type: 'multireg',
    tableId: table.id,
    datasetIds: [dsId('Math score'), dsId('% taking'), dsId('Spending per pupil ($1000)'), dsId('Teacher salary ($1000)'), dsId('Pupils per teacher')],
    options: { yVar: dsId('Math score') },
  },
] as Analysis[];

const g = built.graphs;
const layout: Layout = {
  id: id('lay'),
  name: 'Figure 1: test scores by state',
  widthMm: 175,
  heightMm: 150,
  rows: 2,
  cols: 2,
  panels: [g[1].id, g[0].id, g[2].id, g[3].id],
  letters: 'upper',
  gapMm: 4,
};

let project: Project = {
  ...built,
  info: {
    title: 'State test scores (synthetic)',
    experimenter: '',
    notes:
      'Made-up data to play with: one row per state and year, 2001 to 2008, with smaller tables cut from it, analyses (ANOVA, regression, correlation), graphs and a figure layout. Every number was drawn by a seeded random generator (scripts/make-state-scores.ts in the LDGraph source); none are real scores.',
  },
  tables: [table, ...built.tables],
  analyses: [...own, ...built.analyses],
  layouts: [layout],
};
project = recalcProject(project);
writeFileSync(new URL('../public/examples/state_scores.ldgraph', import.meta.url), JSON.stringify(project) + '\n');
console.log(`state_scores.ldgraph: ${rows.length} rows, ${project.tables.length} tables, ${project.analyses.length} analyses, ${project.graphs.length} graphs, 1 layout`);
