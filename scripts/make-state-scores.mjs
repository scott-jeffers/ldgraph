// Writes public/examples/state_scores.ldgraph: a made-up table of state test scores, one row
// per state and year, for trying the graph builder. Every number comes from the seeded random
// generator below; no published scores or statistics were used. Run: node scripts/make-state-scores.mjs
import { writeFileSync } from 'node:fs';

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
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

// The four US Census regions, a public convention.
const REGIONS = {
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
  const high = { Northeast: 0.8, South: 0.45, West: 0.35, Midwest: 0.15 }[s.region] > rand();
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

const rows = [];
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
const id = (p) => `${p}_ss${(++n).toString(36)}`;
const col = (title, values, levels) => ({ id: id('ds'), title, values: values.map((v) => [v]), ...(levels ? { levels } : {}) });
const table = {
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
};
const project = {
  format: 'ldgraph-project',
  version: 1,
  info: {
    title: 'State test scores (synthetic)',
    experimenter: '',
    notes: 'Made-up data for trying the graph builder: one row per state and year, 2001 to 2008. Every number was drawn by a seeded random generator (scripts/make-state-scores.mjs in the LDGraph source); none are real scores.',
  },
  tables: [table],
  analyses: [],
  graphs: [],
};
writeFileSync(new URL('../public/examples/state_scores.ldgraph', import.meta.url), JSON.stringify(project) + '\n');
console.log(`state_scores.ldgraph: ${rows.length} rows, ${table.datasets.length} columns`);
