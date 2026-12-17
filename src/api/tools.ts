/**
 * The LDGraph tools, shared by the MCP server and the plain HTTP API (server/).
 *
 * Each tool takes JSON and returns text for a person or a model to read, graphs as SVG
 * (the server adds PNG pictures), files, and the same facts as structured data. Nothing
 * here keeps anything: a call builds what it needs, answers, and forgets.
 */
import { decodeProject } from '../io/shareLink';
import { fragmentsIn, isLockHash, isPartHash, joinParts } from '../io/shareMore';
import { exportPzfx, pzfxUnsupported } from '../io/pzfx';
import { safeFileName } from './names';
import { baseName, fileFromArgs, readFile } from './files';
import { emptyProject } from '../model/factory';
import { buildProject } from './build';
import { guideText } from './guide';
import { ADVANCED_SCHEMA, runAdvanced } from './advanced';
import { analysisResults, APP_URL, graphDescription, graphSvg, ldgraphFile, outline, projectToSpec, shareInfo } from './outputs';
import { SpecError, type AnalysisSpec, type GraphSpec, type ProjectSpec, type TableSpec } from './spec';
import type { Project } from '../model/types';

export interface GraphPicture {
  name: string;
  /** What the graph shows, in words (also the picture's alt text). */
  description: string;
  svg: string;
}

export interface FileOut {
  name: string;
  mimeType: string;
  text: string;
}

export interface ToolOutput {
  /** Markdown for the reader. */
  text: string;
  graphs: GraphPicture[];
  files: FileOut[];
  data: Record<string, unknown>;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: Record<string, unknown>) => ToolOutput | Promise<ToolOutput>;
}

/* ------------------------------------------------------------------ schemas */

const num = { type: ['number', 'null'] };
const TABLE_SCHEMA = {
  type: 'object',
  description: 'A data table. See ldgraph_guide for how each table type lays out its data.',
  properties: {
    name: { type: 'string', description: 'Table name, e.g. "Tumor volume".' },
    type: { type: 'string', enum: ['column', 'xy', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested'], description: 'Table type: column (groups to compare), xy (Y against a numeric X), grouped (two factors), contingency (counts), survival (time to event), parts (parts of a whole), multi (multiple variables per subject), nested.' },
    x_title: { type: 'string', description: 'XY and survival tables: X column title, e.g. "Dose (mg/kg)" or "Days". Grouped tables: what the rows are, e.g. "Sex".' },
    x: { type: 'array', items: num, description: 'XY tables: one X value per row.' },
    row_titles: { type: 'array', items: { type: 'string' }, description: 'Grouped, contingency and parts tables: one title per row.' },
    entry: { type: 'string', enum: ['replicates', 'sdn', 'semn', 'cvn', 'sd', 'sem', 'cv', 'pm', 'ul'], description: 'Enter summaries instead of every value: "sdn" means each row is [mean, SD, n], "semn" [mean, SEM, n], "sd" [mean, SD]. Default: every value.' },
    data_sets: {
      type: 'array',
      description: 'The data sets (columns). Each has a title and values; survival groups have times and events instead.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          values: { type: 'array', items: { anyOf: [num, { type: 'string' }, { type: 'array', items: num }] }, description: 'One value per row, or per row a list of replicates (xy, grouped, nested) or of summary numbers (entry). On a multi table a column of text labels becomes a category column (a factor).' },
          times: { type: 'array', items: num, description: 'Survival tables: time of each subject.' },
          events: { type: 'array', items: num, description: 'Survival tables: 1 if the event happened, 0 if censored.' },
        },
      },
    },
  },
  required: ['type', 'data_sets'],
};

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    table: { type: ['string', 'integer'], description: 'Table name (or position from 0). Optional with one table.' },
    type: { type: 'string', description: 'Analysis type id from ldgraph_guide, e.g. "ttest", "anova1", "nonparam", "linreg", "nonlin", "anova2", "survival", "contingency", "descriptive", "correlation".' },
    data_sets: { type: 'array', items: { type: ['string', 'integer'] }, description: 'Data sets to analyze, by title. All when absent.' },
    name: { type: 'string' },
    options: { type: 'object', description: 'Analysis options, e.g. {"tKind": "paired"} or {"postHoc": "dunnett", "family": "control", "control": 0}. See ldgraph_guide.' },
  },
  required: ['type'],
};

const GRAPH_SCHEMA = {
  type: 'object',
  properties: {
    table: { type: ['string', 'integer'], description: 'Table name (or position from 0). Optional with one table.' },
    type: { type: 'string', description: 'Graph type id, e.g. "dots" (every value), "bars", "bars-points", "box", "violin", "connected", "points", "km", "stacked", "heatmap", "pie". See ldgraph_guide.' },
    title: { type: 'string' },
    x_title: { type: 'string' },
    y_title: { type: 'string' },
    error_bars: { type: 'string', enum: ['sd', 'sem', 'ci95', 'none'] },
    analysis: { type: ['string', 'integer', 'boolean'], description: 'Analysis whose significance brackets or fitted curve to draw. Default: the first one of the table that can be drawn; false for none.' },
    options: { type: 'object', description: 'More graph settings, e.g. {"yFromZero": false, "yLog": true, "palette": "mono", "pLabel": "p"}.' },
  },
};

const PROJECT_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    notes: { type: 'string', description: 'Notes kept with the project, e.g. how the data were collected.' },
    tables: { type: 'array', items: TABLE_SCHEMA },
    analyses: { type: 'array', items: ANALYSIS_SCHEMA },
    graphs: { type: 'array', items: GRAPH_SCHEMA, description: 'Graphs to draw. One per table, in its usual style, when absent.' },
  },
  required: ['tables'],
};

/* ------------------------------------------------------------------ helpers */

function list(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new SpecError(`${what} must be a list.`);
  return v;
}

function obj(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new SpecError(`${what} must be an object.`);
  return v as Record<string, unknown>;
}

function resultsMarkdown(p: Project): { md: string; results: ReturnType<typeof analysisResults> } {
  const results = analysisResults(p);
  const md = results
    .map((r) => [`## ${r.name}`, r.error ? `Could not run: ${r.error}` : '', r.summary ?? '', r.text].filter(Boolean).join('\n\n'))
    .join('\n\n');
  return { md, results };
}

function pictures(p: Project): GraphPicture[] {
  return p.graphs.map((g) => ({ name: g.name, description: graphDescription(p, g), svg: graphSvg(p, g) }));
}

function pzfxFile(p: Project): { file: FileOut | null; note: string } {
  const skipped = pzfxUnsupported(p);
  const kept = p.tables.length - skipped.length;
  const note = skipped.length ? `The .pzfx file leaves out ${skipped.map((t) => `"${t.name}"`).join(', ')} (Multiple variables and Nested tables have no .pzfx form).` : '';
  if (!kept) return { file: null, note: 'None of these tables has a .pzfx form, so no .pzfx file was made.' };
  return { file: { name: `${safeFileName(p.info.title)}.pzfx`, mimeType: 'application/xml', text: exportPzfx(p) }, note };
}

function linkLines(p: Project): { md: string; share: ReturnType<typeof shareInfo> } {
  const share = shareInfo(p);
  return {
    share,
    md: `**[Open in LDGraph](${share.url})**: the tables, results and graphs, live-linked so any change updates every result. ${share.length.toLocaleString('en-US')} characters. ${share.fits} The project travels inside the link; nothing is stored on a server.`,
  };
}

/** The answer for a finished project: results, pictures, the link and any files asked for. */
function projectOutput(p: Project, args: Record<string, unknown>, intro: string[] = []): ToolOutput {
  const { md: resultsMd, results } = resultsMarkdown(p);
  const link = linkLines(p);
  const files: FileOut[] = [];
  const notes: string[] = [];
  if (args.pzfx === true) {
    const z = pzfxFile(p);
    if (z.file) files.push(z.file);
    if (z.note) notes.push(z.note);
  }
  if (args.ldgraph_file === true || link.share.tier === 'too-long') files.push({ name: `${safeFileName(p.info.title)}.ldgraph`, mimeType: 'application/json', text: ldgraphFile(p) });
  const graphs = args.pictures === false ? [] : pictures(p);
  const text = [`# ${p.info.title}`, link.md, ...intro, outline(p), resultsMd, ...notes, 'All P values are two-tailed; confidence intervals are 95%.'].filter(Boolean).join('\n\n');
  return {
    text,
    graphs,
    files,
    data: { title: p.info.title, link: link.share.url, link_length: link.share.length, link_fits: link.share.tier, results: results.map(({ text: _t, ...r }) => r), graphs: graphs.map((g) => ({ name: g.name, description: g.description })) },
  };
}

/* ------------------------------------------------------------------ tools */

export const TOOLS: ToolDef[] = [
  {
    name: 'ldgraph_guide',
    title: 'LDGraph guide',
    description: 'How to describe an LDGraph project: the table types and how each lays out its data, which analyses fit each table (with options and defaults), and which graph types fit. Read this before building anything other than a simple column, XY or grouped project.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['all', 'tables', 'analyses', 'graphs', 'pictures'], description: 'Default all. "pictures": how to read data from a picture of a graph and check the redraw.' } } },
    run(args) {
      const topic = (args.topic as 'all' | 'tables' | 'analyses' | 'graphs' | 'pictures' | undefined) ?? 'all';
      if (!['all', 'tables', 'analyses', 'graphs', 'pictures'].includes(topic)) throw new SpecError('topic must be all, tables, analyses, graphs or pictures.');
      return { text: guideText(topic), graphs: [], files: [], data: {} };
    },
  },
  {
    name: 'create_project',
    title: 'Create an LDGraph project',
    description:
      'Build a complete LDGraph project from data: tables, analyses (t tests, ANOVA, regression, curve fits, survival and more) and graphs. Returns the results, a picture of each graph, and a link that opens the whole project in LDGraph (free, runs in the browser) with every result live-linked to its data. Optionally also returns the data as a .pzfx file and the project as an .ldgraph file. Give the person the link.',
    inputSchema: {
      type: 'object',
      properties: {
        project: PROJECT_SCHEMA,
        pictures: { type: 'boolean', description: 'Return a picture of each graph. Default true.' },
        pzfx: { type: 'boolean', description: 'Also return the data tables as a .pzfx file. Default false.' },
        ldgraph_file: { type: 'boolean', description: 'Also return the project as an .ldgraph file (for projects too big for a link). Default false.' },
      },
      required: ['project'],
    },
    run(args) {
      return projectOutput(buildProject(obj(args.project, 'project') as unknown as ProjectSpec), args);
    },
  },
  {
    name: 'open_file',
    title: 'Open a data file',
    description:
      'Open a data file the person gives you and turn it into an LDGraph project: CSV or TSV text, an Excel workbook (.xlsx), an XML data-table file (.pzfx), the zipped project file of common commercial graphing programs, or an .ldgraph project. Pass the file as content_text (text files), content_base64 (any file, up to 6 MB) or url (an https link to download it from). Returns its tables, a picture of each graph, results of any analyses you add, and a link that opens it all in LDGraph. Optionally also returns the data as a .pzfx file. Analyses and graphs refer to the file\'s tables by name; call once without them to see the names.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'The file name with its extension, e.g. "Figure 2.xlsx". It says how to read the file. Optional with url.' },
        content_text: { type: 'string', description: 'The file\'s text, for .csv, .tsv, .txt, .pzfx and .ldgraph files.' },
        content_base64: { type: 'string', description: 'The file\'s bytes in base64, for any file (needed for .xlsx and zipped project files).' },
        url: { type: 'string', description: 'An https link to the file, e.g. on figshare, Zenodo or GitHub. Downloaded once and not kept.' },
        analyses: { type: 'array', items: ANALYSIS_SCHEMA, description: 'Analyses to run on the file\'s tables. For an .ldgraph project, these replace its own.' },
        graphs: { type: 'array', items: GRAPH_SCHEMA, description: 'Graphs to draw. One per table in its usual style when absent (an .ldgraph project keeps its own).' },
        pictures: { type: 'boolean', description: 'Return a picture of each graph. Default true.' },
        pzfx: { type: 'boolean', description: 'Also return the data tables as a .pzfx file. Default false.' },
        ldgraph_file: { type: 'boolean', description: 'Also return the project as an .ldgraph file. Default false.' },
      },
    },
    async run(args) {
      const file = await fileFromArgs(args);
      const opened = readFile(file.name, file.bytes);
      if (!opened.tables.length) throw new SpecError(`No data tables LDGraph can read were found in ${file.name}.${opened.skipped.length ? ` Not read: ${opened.skipped.join(', ')}.` : ''}`);
      const source: Project = opened.project ?? { ...emptyProject(), info: { title: baseName(file.name), experimenter: '', notes: '' }, tables: opened.tables };
      const spec = projectToSpec(source);
      if (args.analyses !== undefined) spec.analyses = list(args.analyses, 'analyses') as AnalysisSpec[];
      if (args.graphs !== undefined) spec.graphs = list(args.graphs, 'graphs') as GraphSpec[];
      else if (!opened.project) delete spec.graphs;
      const p = buildProject(spec);
      const tablesJson = JSON.stringify(spec.tables);
      const intro = [
        `Opened ${file.name}: ${p.tables.length} data table${p.tables.length === 1 ? '' : 's'}.${opened.skipped.length ? ` Not read: ${opened.skipped.join(', ')}.` : ''}`,
        tablesJson.length <= 20_000 ? '## The tables as create_project input\n\n```json\n' + tablesJson + '\n```' : 'The tables are too large to list here; refer to them by name.',
      ];
      const out = projectOutput(p, args, intro);
      return { ...out, data: { ...out.data, file: file.name, skipped: opened.skipped, tables: spec.tables.map((t) => ({ name: t.name, type: t.type, data_sets: t.data_sets.map((d) => d.title) })) } };
    },
  },
  {
    name: 'run_analysis',
    title: 'Run one analysis',
    description: 'Run one statistical analysis on one table and return the full results (e.g. a t test, one-way ANOVA with Tukey comparisons, linear or nonlinear regression, Kaplan-Meier with log-rank, Fisher\'s exact test). Use create_project instead when the person also wants a graph or a link.',
    inputSchema: {
      type: 'object',
      properties: { table: TABLE_SCHEMA, analysis: { ...ANALYSIS_SCHEMA, properties: { ...ANALYSIS_SCHEMA.properties, table: undefined } } },
      required: ['table', 'analysis'],
    },
    run(args) {
      const a = { ...obj(args.analysis, 'analysis'), table: 0 } as unknown as AnalysisSpec;
      const p = buildProject({ tables: [obj(args.table, 'table') as unknown as TableSpec], analyses: [a], graphs: [] });
      const { md, results } = resultsMarkdown(p);
      return { text: `${md}\n\nAll P values are two-tailed; confidence intervals are 95%.`, graphs: [], files: [], data: { results: results.map(({ text: _t, ...r }) => r) } };
    },
  },
  {
    name: 'advanced_analysis',
    title: 'Run an analysis that is not in the app',
    description:
      'Analyses not in the LDGraph app: linear discriminant analysis (predict a group from several measurements, with classification and leave-one-out accuracy), exploratory factor analysis (maximum likelihood, varimax, KMO and Bartlett), PLS regression (many correlated predictors, cross-validated Q², VIP), time series (autocorrelation, Ljung-Box, seasonal decomposition, AR forecast with 95% intervals) reliability growth (Crow-AMSAA from failure times), decision trees (CART rules, cross-validated accuracy) and conjoint analysis (ratings- or choice-based part-worths and importance). Give the data as named columns. Returns results as text and data, no link.',
    inputSchema: ADVANCED_SCHEMA as unknown as Record<string, unknown>,
    run(args) {
      const r = runAdvanced(args);
      return { text: r.text, graphs: [], files: [], data: r.data };
    },
  },
  {
    name: 'render_graph',
    title: 'Draw a graph',
    description: 'Draw one graph of one table and return it as a picture (PNG) and as an SVG file for journals. To draw significance brackets or a fitted curve, also give the analysis that makes them.',
    inputSchema: {
      type: 'object',
      properties: {
        table: TABLE_SCHEMA,
        graph: { ...GRAPH_SCHEMA, properties: { ...GRAPH_SCHEMA.properties, table: undefined, analysis: undefined } },
        analysis: { ...ANALYSIS_SCHEMA, properties: { ...ANALYSIS_SCHEMA.properties, table: undefined }, description: 'Optional analysis whose brackets or curve the graph draws.' },
        link: { type: 'boolean', description: 'Also return a link that opens the graph in LDGraph. Default true.' },
      },
      required: ['table'],
    },
    run(args) {
      const an = args.analysis === undefined ? [] : [{ ...obj(args.analysis, 'analysis'), table: 0 } as unknown as AnalysisSpec];
      const g = { ...(args.graph === undefined ? {} : obj(args.graph, 'graph')), table: 0 } as unknown as GraphSpec;
      const p = buildProject({ tables: [obj(args.table, 'table') as unknown as TableSpec], analyses: an, graphs: [g] });
      const graphs = pictures(p);
      const svgFile: FileOut = { name: `${safeFileName(graphs[0].name)}.svg`, mimeType: 'image/svg+xml', text: graphs[0].svg };
      const link = args.link === false ? null : linkLines(p);
      return {
        text: [graphs[0].description, link?.md].filter(Boolean).join('\n\n'),
        graphs,
        files: [svgFile],
        data: { description: graphs[0].description, ...(link ? { link: link.share.url } : {}) },
      };
    },
  },
  {
    name: 'export_pzfx',
    title: 'Save tables as .pzfx',
    description: 'Save data tables as a .pzfx file (an XML data-table format that common commercial graphing programs open). Data tables only; analyses and graphs are not part of the file.',
    inputSchema: { type: 'object', properties: { project: PROJECT_SCHEMA }, required: ['project'] },
    run(args) {
      const spec = obj(args.project, 'project') as unknown as ProjectSpec;
      const p = buildProject({ ...spec, analyses: [], graphs: [] });
      const z = pzfxFile(p);
      return { text: [z.file ? `Saved ${p.tables.length - pzfxUnsupported(p).length} table(s) as ${z.file.name}.` : '', z.note].filter(Boolean).join(' '), graphs: [], files: z.file ? [z.file] : [], data: { file: z.file?.name ?? null } };
    },
  },
  {
    name: 'read_share_link',
    title: 'Read an LDGraph link',
    description: 'Open an LDGraph share link (ldgraph.com/app/#share=…) that someone sent: returns its tables, fresh results of its analyses, its graphs, and the whole project as the JSON create_project takes, so it can be reviewed, changed and sent back as a new link. The link itself is never stored.',
    inputSchema: {
      type: 'object',
      properties: {
        link: { type: 'string', description: 'The whole link, or the part from #share= on. For a project split across several links (#sharepart=), paste all of them.' },
        pictures: { type: 'boolean', description: 'Return a picture of each graph. Default false.' },
      },
      required: ['link'],
    },
    run(args) {
      if (typeof args.link !== 'string') throw new SpecError('link must be text.');
      const found = fragmentsIn(args.link);
      if (!found.length) throw new SpecError(`That isn't an LDGraph share link: it has no "#share=" part. Links look like ${APP_URL}#share=1.…`);
      if (found.some(isLockHash)) throw new SpecError('That link is locked with a passphrase. Ask the person to open it in LDGraph and share it again without a passphrase, or to send the project file.');
      let p: Project;
      try {
        // A project split across several links: all of them must be pasted together.
        p = decodeProject(found.some(isPartHash) ? joinParts(found) : args.link.slice(args.link.indexOf('#share=')).trim());
      } catch (e) {
        throw new SpecError(e instanceof Error ? e.message : String(e));
      }
      const spec = projectToSpec(p);
      const { md, results } = resultsMarkdown(p);
      const graphs = args.pictures === true ? pictures(p) : [];
      return {
        text: [outline(p), md, '## The project as create_project input', '```json\n' + JSON.stringify(spec) + '\n```'].filter(Boolean).join('\n\n'),
        graphs,
        files: [],
        data: { project: spec, results: results.map(({ text: _t, ...r }) => r) },
      };
    },
  },
];

export function findTool(name: string): ToolDef | undefined {
  return TOOLS.find((t) => t.name === name);
}

/** Strip the JSON Schema fields left undefined above, so the schemas serialize cleanly. */
export function toolList(): { name: string; title: string; description: string; inputSchema: Record<string, unknown> }[] {
  return TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema: JSON.parse(JSON.stringify(inputSchema)) }));
}
