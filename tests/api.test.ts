import { splitFragment } from '../src/io/shareMore';
import { describe, expect, it } from 'vitest';
import { buildProject } from '../src/api/build';
import { guideText } from '../src/api/guide';
import { projectToSpec, shareInfo } from '../src/api/outputs';
import { SpecError, type ProjectSpec } from '../src/api/spec';
import { findTool, toolList } from '../src/api/tools';
import { decodeProject } from '../src/io/shareLink';
import { tTest } from '../src/stats/ttest';
import { runAnalysis } from '../src/analysis/run';

const vehicle = [412, 388, 455, 501, 397, 430];
const drug = [290, 305, 262, 318, 274, 301];

const tumor: ProjectSpec = {
  title: 'Tumor volume',
  tables: [{ name: 'Day 21', type: 'column', data_sets: [{ title: 'Vehicle', values: vehicle }, { title: 'Drug', values: drug }] }],
  analyses: [{ type: 'ttest' }],
  graphs: [{ type: 'bars', error_bars: 'sem', y_title: 'Tumor volume (mm³)' }],
};

const run = (name: string, args: Record<string, unknown>) => findTool(name)!.run(args);

describe('API: building projects', () => {
  it('builds tables, analyses and graphs with the app’s own factories', () => {
    const p = buildProject(tumor);
    expect(p.format).toBe('ldgraph-project');
    expect(p.tables[0].datasets.map((d) => d.title)).toEqual(['Vehicle', 'Drug']);
    expect(p.tables[0].datasets[1].values.map((r) => r[0])).toEqual(drug);
    expect(p.analyses[0].name).toBe('t test of Day 21');
    // The graph draws the t test's brackets without being told.
    expect(p.graphs[0].options.comparisonsFrom).toBe(p.analyses[0].id);
    expect(p.graphs[0].options.style).toBe('bar');
    expect(p.graphs[0].options.errorBar).toBe('sem');
  });

  it('gives the same P value as the statistics code', () => {
    const p = buildProject(tumor);
    const out = runAnalysis(p.analyses[0], p.tables[0]);
    const ref = tTest(vehicle, drug, 'unpaired');
    expect(out.tabs[0].rows.find((r) => r.label === 'P value')?.value).toBe('<0.0001');
    expect(ref.p).toBeLessThan(0.0001);
  });

  it('makes one graph per table when none are asked for', () => {
    const p = buildProject({ tables: [tumor.tables[0], { name: 'Second', type: 'xy', x: [1, 2, 3], data_sets: [{ values: [2, 4, 6] }] }] });
    expect(p.graphs).toHaveLength(2);
    expect(p.graphs[1].options.style).toBe('points-line');
  });

  it('lays out survival times and events one subject per row', () => {
    const p = buildProject({
      tables: [{ name: 'Mice', type: 'survival', x_title: 'Days', data_sets: [{ title: 'Control', times: [5, 8, 12], events: [1, 1, 0] }, { title: 'Treated', times: [10, 20], events: [1, 0] }] }],
      analyses: [{ type: 'survival' }],
    });
    const t = p.tables[0];
    expect(t.x).toEqual([5, 8, 12, 10, 20]);
    expect(t.datasets[0].values.map((r) => r[0])).toEqual([1, 1, 0, null, null]);
    expect(t.datasets[1].values.map((r) => r[0])).toEqual([null, null, null, 1, 0]);
    expect(runAnalysis(p.analyses[0], t).error).toBeUndefined();
    // And back to times and events.
    expect(projectToSpec(p).tables[0].data_sets[1]).toEqual({ title: 'Treated', times: [10, 20], events: [1, 0] });
  });

  it('takes replicates and summary rows', () => {
    const p = buildProject({
      tables: [
        { name: 'Reps', type: 'grouped', row_titles: ['Male', 'Female'], data_sets: [{ title: 'WT', values: [[1, 2, 3], [4, 5, 6]] }, { title: 'KO', values: [[2, 3, 4], [6, 7, 8]] }] },
        { name: 'Means', type: 'column', entry: 'sdn', data_sets: [{ title: 'A', values: [[10, 2, 6]] }, { title: 'B', values: [[14, 2.5, 6]] }] },
      ],
      analyses: [{ table: 'Reps', type: 'anova2' }, { table: 'Means', type: 'ttest' }],
    });
    expect(p.tables[0].replicates).toBe(3);
    expect(p.tables[1].yFormat).toBe('sdn');
    for (const a of p.analyses) expect(runAnalysis(a, p.tables.find((t) => t.id === a.tableId)).error).toBeUndefined();
  });

  it('draws a fitted curve on an XY graph from a curve fit', () => {
    const x = [-9, -8, -7, -6, -5, -4];
    const p = buildProject({
      tables: [{ name: 'Dose', type: 'xy', x_title: 'log[agonist]', x, data_sets: [{ title: 'Response', values: [2, 8, 30, 72, 95, 99] }] }],
      analyses: [{ type: 'nonlin', options: { model: 'agonist4' } }],
    });
    expect(p.graphs[0].options.fitFrom).toBe(p.analyses[0].id);
  });

  it('says plainly what is wrong with a request', () => {
    const bad = (spec: unknown) => () => buildProject(spec as ProjectSpec);
    expect(bad({ tables: [] })).toThrow(SpecError);
    expect(bad({ tables: [{ type: 'pie', data_sets: [{ values: [1] }] }] })).toThrow(/type must be one of/);
    expect(bad({ tables: [{ type: 'xy', data_sets: [{ values: [1, 2] }] }] })).toThrow(/needs x/);
    expect(bad({ tables: [{ type: 'column', data_sets: [{ values: [1, 'x'] }] }] })).toThrow(/must be a number/);
    expect(bad({ ...tumor, analyses: [{ type: 'linreg' }] })).toThrow(/doesn't fit the Column table "Day 21". Analyses that fit: .*ttest/);
    expect(bad({ ...tumor, analyses: [{ type: 'transform' }] })).toThrow(/makes a new data table/);
    expect(bad({ ...tumor, analyses: [{ type: 'ttest', data_sets: ['Vehicle', 'Placebo'] }] })).toThrow(/no data set "Placebo"/);
    expect(bad({ ...tumor, graphs: [{ type: 'km' }] })).toThrow(/doesn't fit/);
    expect(bad({ tables: [tumor.tables[0], tumor.tables[0]] })).toThrow(/Two tables are named/);
    expect(bad({ tables: [{ type: 'column', data_sets: [{ values: Array(100_001).fill(1) }] }] })).toThrow(/more than 100,000 values/);
  });

  it('turns a project back into the JSON it was built from', () => {
    const p = buildProject(tumor);
    const again = buildProject(projectToSpec(p));
    expect(again.tables[0].datasets.map((d) => d.values)).toEqual(p.tables[0].datasets.map((d) => d.values));
    expect(again.analyses.map((a) => [a.type, a.name])).toEqual(p.analyses.map((a) => [a.type, a.name]));
    expect(again.graphs[0].options.style).toBe('bar');
    expect(again.graphs[0].options.comparisonsFrom).toBe(again.analyses[0].id);
  });
});

describe('API: tools', () => {
  it('lists the tools with schemas', () => {
    const tools = toolList();
    expect(tools.map((t) => t.name)).toEqual(['ldgraph_guide', 'create_project', 'open_file', 'run_analysis', 'advanced_analysis', 'render_graph', 'export_pzfx', 'read_share_link']);
    for (const t of tools) expect(t.inputSchema.type).toBe('object');
    // No product names of commercial software in anything a caller reads.
    expect(JSON.stringify(tools) + guideText()).not.toMatch(/prism|graphpad/i);
  });

  it('create_project returns results, graphs and a link that opens the same project', () => {
    const out = run('create_project', { project: tumor, pzfx: true });
    expect(out.text).toContain('Open in LDGraph');
    expect(out.text).toContain('Unpaired t test');
    expect(out.graphs).toHaveLength(1);
    expect(out.graphs[0].svg).toMatch(/^<\?xml[^]*<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(out.graphs[0].svg).toContain('****');
    expect(out.graphs[0].svg).not.toMatch(/data-screen-only|data-el=/);
    const link = out.data.link as string;
    expect(link.startsWith('https://ldgraph.com/app/#share=1.')).toBe(true);
    const p = decodeProject(new URL(link).hash);
    expect(p.tables[0].datasets[0].values.map((r) => r[0])).toEqual(vehicle);
    expect(out.data.link_fits).toBe('anywhere');
    const pz = out.files.find((f) => f.name.endsWith('.pzfx'))!;
    expect(pz.text).toContain('<Title>Drug</Title><Subcolumn>' + drug.map((v) => `<d>${v}</d>`).join('') + '</Subcolumn>');
  });

  it('run_analysis answers one question without a graph', () => {
    const out = run('run_analysis', { table: tumor.tables[0], analysis: { type: 'anova1' } });
    expect(out.text).toContain('One-way ANOVA');
    expect(out.graphs).toHaveLength(0);
  });

  it('render_graph returns a picture, an SVG file and a link', () => {
    const out = run('render_graph', { table: tumor.tables[0], graph: { type: 'box' }, analysis: { type: 'ttest' } });
    expect(out.graphs).toHaveLength(1);
    expect(out.files[0].name).toMatch(/\.svg$/);
    expect(out.data.link).toMatch(/#share=1\./);
  });

  it('read_share_link reads a link back with fresh results', () => {
    const made = run('create_project', { project: tumor });
    const out = run('read_share_link', { link: `Here it is: ${made.data.link}` });
    expect(out.text).toContain('Day 21');
    expect(out.text).toContain('P value');
    expect((out.data.project as ProjectSpec).tables[0].data_sets[0].values).toEqual(vehicle);
    expect(() => run('read_share_link', { link: 'https://ldgraph.com/app/' })).toThrow(/no "#share="/);
    expect(() => run('read_share_link', { link: '#share=1.AAAA' })).toThrow(/damaged/);
    // A project split across several links reads back when all of them are pasted.
    const hash = (made.data.link as string).slice((made.data.link as string).indexOf('#'));
    const parts = splitFragment(hash, 'https://ldgraph.com/app/', 600);
    expect(parts.length).toBeGreaterThan(1);
    expect(run('read_share_link', { link: parts.reverse().join('\n') }).text).toContain('Day 21');
    expect(() => run('read_share_link', { link: parts[0] })).toThrow(/missing/);
  });

  it('export_pzfx says which tables have no .pzfx form', () => {
    const out = run('export_pzfx', { project: { tables: [tumor.tables[0], { name: 'Vars', type: 'multi', data_sets: [{ values: [1, 2] }, { values: [3, 4] }] }] } });
    expect(out.files).toHaveLength(1);
    expect(out.text).toContain('leaves out "Vars"');
  });

  it('gives a link length the app’s Share dialog would agree with', () => {
    const s = shareInfo(buildProject(tumor));
    expect(s.length).toBe(s.url.length);
    expect(s.tier).toBe('anywhere');
  });

  it('the guide names every table type and the analyses that fit', () => {
    const g = guideText();
    for (const k of ['column', 'xy', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested']) expect(g).toContain(`**${k}**`);
    expect(g).toContain('**ttest**');
    expect(g).toContain('**anova2**');
    expect(g).not.toContain('**transform**');
  });
});

describe('API: text columns and the general linear model', () => {
  const spec: ProjectSpec = {
    tables: [
      {
        name: 'Tablets',
        type: 'multi',
        data_sets: [
          { title: 'Dissolution', values: [70, 72, 68, 75, 77, 74, 69, 71, 80, 82] },
          { title: 'Site', values: ['North', 'North', 'North', 'South', 'South', 'South', 'north', 'East', 'East', 'East'] },
          { title: 'Hardness', values: [8, 9, 7, 9, 10, 8, 7, 8, 11, 12] },
        ],
      },
    ],
    analyses: [{ type: 'glm', options: { yVar: 'Dissolution', glmInteractions: 'none' } }],
  };
  it('makes a category column from text and runs the model with it as a factor', () => {
    const p = buildProject(spec);
    const site = p.tables[0].datasets[1];
    expect(site.levels).toEqual(['North', 'South', 'East']);
    expect(site.values.map((r) => r[0])).toEqual([1, 1, 1, 2, 2, 2, 1, 3, 3, 3]);
    const out = runAnalysis(p.analyses[0], p.tables[0]);
    expect(out.error).toBeUndefined();
    expect(out.tabs[0].rows.map((r) => r.label)).toContain('Site');
    expect(out.tabs[1].rows.map((r) => r.label)).toContain('North − South');
  });
  it('gives the labels back as text and keeps factor choices by title', () => {
    const p = buildProject({ ...spec, analyses: [{ type: 'glm', options: { yVar: 'Dissolution', glmFactors: ['Hardness'] } }] });
    expect(p.analyses[0].options.glmFactors).toEqual([p.tables[0].datasets[2].id]);
    const back = projectToSpec(p);
    expect(back.tables![0].data_sets![1].values).toEqual(['North', 'North', 'North', 'South', 'South', 'South', 'North', 'East', 'East', 'East']);
    expect(back.analyses![0].options!.glmFactors).toEqual(['Hardness']);
  });
});
