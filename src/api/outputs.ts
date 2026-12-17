/**
 * What the API hands back for a project: results as text, graphs as SVG, the share link,
 * and the project again as plain JSON (for a link someone sends to be read and changed).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as mapGeo from '../graph/mapGeo';
import { setMapGeo } from '../graph/mapDraw';
import { runAnalysis } from '../analysis/run';
import type { AnalysisOutput, ResultTab } from '../analysis/output';
import { currentType } from '../graph/graphTypes';
import { GraphSVG } from '../graph/GraphSVG';
import { describeGraph } from '../graph/describe';
import { encodeProject, linkTier, type LinkTier } from '../io/shareLink';
import { APP_DOMAIN, APP_PATH } from '../brand';
import { defaultGraphOptions, letter, usedRows } from '../model/factory';
import { KINDS } from '../model/kinds';
import type { Analysis, DataTable, Graph, GraphOptions, Project } from '../model/types';
import type { AnalysisSpec, GraphSpec, ProjectSpec, TableSpec } from './spec';

export const APP_URL = `https://${APP_DOMAIN}/${APP_PATH}`;

export interface AnalysisResult {
  name: string;
  type: string;
  table: string;
  /** One plain sentence with the main result, when the analysis gives one. */
  summary?: string;
  error?: string;
  /** Every results tab, as readable text. */
  text: string;
}

function tabText(tab: ResultTab): string {
  const out = [`### ${tab.name}`];
  if (tab.columns?.some((c) => c)) {
    const cells = (r: string[]) => `| ${r.map((c) => c.replace(/\|/g, '/')).join(' | ')} |`;
    out.push(cells(['', ...tab.columns]), cells(['', ...tab.columns].map(() => '---')));
    for (const r of tab.rows) out.push(r.section ? cells([`**${r.label}**`, ...tab.columns.map(() => '')]) : cells([r.label, ...(r.values ?? [r.value ?? ''])]));
  } else {
    for (const r of tab.rows) out.push(r.section ? `\n**${r.label}**` : `- ${r.label}: ${r.value ?? r.values?.join(', ') ?? ''}`);
  }
  return out.join('\n');
}

/** Each analysis runs once per request, though both its results and its graph need it (a curve fit can take tens of ms). */
const ran = new WeakMap<Analysis, AnalysisOutput>();
function outputFor(a: Analysis, t: DataTable | undefined): AnalysisOutput {
  let out = ran.get(a);
  if (!out) {
    try {
      out = runAnalysis(a, t);
    } catch (e) {
      out = { tabs: [], error: e instanceof Error ? e.message : String(e) };
    }
    ran.set(a, out);
  }
  return out;
}

function outputOf(p: Project, analysisId: string): AnalysisOutput | null {
  const a = p.analyses.find((x) => x.id === analysisId);
  return a ? outputFor(a, p.tables.find((t) => t.id === a.tableId)) : null;
}

/** Run every analysis of a project. */
export function analysisResults(p: Project): AnalysisResult[] {
  return p.analyses.map((a) => {
    const t = p.tables.find((x) => x.id === a.tableId);
    const out = outputFor(a, t);
    return {
      name: a.name,
      type: a.type,
      table: t?.name ?? '',
      ...(out.summary ? { summary: out.summary } : {}),
      ...(out.error ? { error: out.error } : {}),
      text: out.tabs.map(tabText).join('\n\n'),
    };
  });
}

// The server draws in one pass, so map outlines are bundled rather than loaded on demand.
setMapGeo(mapGeo);

/** A graph drawn by the app's own graph code, as an SVG file. */
export function graphSvg(p: Project, g: Graph): string {
  const t = p.tables.find((x) => x.id === g.tableId);
  if (!t) throw new Error(`Graph "${g.name}" has no table.`);
  const comparisons = g.options.comparisonsFrom ? outputOf(p, g.options.comparisonsFrom) : null;
  const fit = g.options.fitFrom ? outputOf(p, g.options.fitFrom) : null;
  const markup = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g, comparisons, fit }));
  // Same clean-up as the app's SVG export: the parts that only help on screen go.
  const clean = markup
    .replace(/<(rect|circle|polyline|path|line)\b[^>]*\sdata-screen-only\b[^>]*?(?:\/>|>\s*<\/\1>)/g, '')
    .replace(/\s(?:data-[a-z-]+|tabindex)="[^"]*"/g, '')
    .replace(/\sstyle="[^"]*"/, '');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + clean;
}

export function graphDescription(p: Project, g: Graph): string {
  const t = p.tables.find((x) => x.id === g.tableId);
  return t ? describeGraph(t, g) : g.name;
}

export interface ShareInfo {
  url: string;
  length: number;
  tier: LinkTier;
  /** Where a link this long can go, in plain words. */
  fits: string;
}

const TIER_WORDS: Record<LinkTier, string> = {
  anywhere: 'Short enough to paste anywhere.',
  email: 'Fits in email and chat apps; text messages and some social apps may cut it short.',
  long: 'Opens when pasted into a browser, but most apps will cut it short. Send the .ldgraph file instead if it has to travel.',
  'too-long': 'Too long for a link. Send the .ldgraph file instead.',
};

export function shareInfo(p: Project, base = APP_URL): ShareInfo {
  const url = base + encodeProject(p);
  const tier = linkTier(url.length);
  return { url, length: url.length, tier, fits: TIER_WORDS[tier] };
}

/** The project as an .ldgraph file, which the app opens with File › Open. */
export function ldgraphFile(p: Project): string {
  return JSON.stringify(p, null, 1);
}

/** Variables chosen by data set id in the app are named by title in the API. */
function optionsByTitle(o: Analysis['options'], t: DataTable | undefined): Analysis['options'] {
  const out = { ...o };
  for (const key of ['yVar', 'timeVar', 'eventVar', 'exposureVar', 'grrPart', 'grrOperator'] as const) {
    const d = out[key] ? t?.datasets.find((x) => x.id === out[key]) : undefined;
    if (d) out[key] = d.title;
  }
  for (const key of ['glmFactors', 'doeFactors'] as const) {
    const list = out[key];
    if (list) out[key] = list.map((id) => t?.datasets.find((x) => x.id === id)?.title ?? id);
  }
  return out;
}

/** The project back as the plain JSON the API takes, so it can be changed and sent again. */
export function projectToSpec(p: Project): ProjectSpec {
  const tables: TableSpec[] = p.tables.map((t) => {
    const info = KINDS[t.kind];
    const rows = usedRows(t);
    const reps = t.replicates;
    const spec: TableSpec = { name: t.name, type: t.kind, data_sets: [] };
    if (t.yFormat && t.yFormat !== 'replicates') spec.entry = t.yFormat;
    if (t.kind === 'survival') {
      // Each group's subjects as times and events, the way people write survival data down.
      spec.x_title = t.xTitle;
      spec.data_sets = t.datasets.map((d) => {
        const rowsOf = d.values.slice(0, rows).map((r, i) => [t.x[i], r[0]] as const).filter(([, ev]) => ev !== null && ev !== undefined);
        return { title: d.title, times: rowsOf.map(([tm]) => tm ?? null), events: rowsOf.map(([, ev]) => ev ?? null) };
      });
      return spec;
    }
    if (info.hasX) {
      spec.x_title = t.xTitle;
      spec.x = t.x.slice(0, rows);
    }
    if (info.hasRowTitles) {
      spec.row_titles = (t.rowTitles ?? []).slice(0, rows);
      if (t.xTitle) spec.x_title = t.xTitle;
    }
    spec.data_sets = t.datasets.map((d) => ({
      title: d.title,
      values: d.levels
        ? d.values.slice(0, rows).map((r) => (r[0] == null ? null : (d.levels![r[0] - 1] ?? String(r[0]))))
        : d.values.slice(0, rows).map((r) => (reps > 1 || spec.entry ? r.slice(0, reps) : (r[0] ?? null))),
    }));
    return spec;
  });
  const analyses: AnalysisSpec[] = p.analyses.map((a) => {
    const t = p.tables.find((x) => x.id === a.tableId);
    return {
      table: t?.name,
      type: a.type,
      name: a.name,
      data_sets: a.datasetIds.map((id) => {
        const k = t?.datasets.findIndex((d) => d.id === id) ?? -1;
        return k >= 0 ? t!.datasets[k].title || letter(k) : id;
      }),
      ...(Object.keys(a.options).length ? { options: optionsByTitle(a.options, t) } : {}),
    };
  });
  const graphs: GraphSpec[] = p.graphs.map((g) => {
    const t = p.tables.find((x) => x.id === g.tableId);
    const linked = p.analyses.find((a) => a.id === (g.options.comparisonsFrom ?? g.options.fitFrom));
    const spec: GraphSpec = { table: t?.name, title: g.options.title, x_title: g.options.xTitle, y_title: g.options.yTitle, error_bars: g.options.errorBar };
    if (t) {
      const type = currentType(t, g.options);
      if (type) spec.type = type;
      // Settings that differ from a new graph of this type, without the ids only this project knows.
      const base = defaultGraphOptions(t) as unknown as Record<string, unknown>;
      const rest: Record<string, unknown> = {};
      const skip = new Set<keyof GraphOptions>(['title', 'xTitle', 'yTitle', 'errorBar', 'comparisonsFrom', 'fitFrom', 'series', 'view', 'style', 'showPoints']);
      for (const [k, v] of Object.entries(g.options)) if (!skip.has(k as keyof GraphOptions) && JSON.stringify(v) !== JSON.stringify(base[k])) rest[k] = v;
      if (Object.keys(rest).length) spec.options = rest as Partial<GraphOptions>;
    }
    spec.analysis = linked ? linked.name : false;
    return spec;
  });
  return { title: p.info.title, ...(p.info.notes ? { notes: p.info.notes } : {}), tables, analyses, graphs };
}

/** A short outline of a project: its tables, analyses and graphs. */
export function outline(p: Project): string {
  const lines = [`Project "${p.info.title}"`];
  for (const t of p.tables) lines.push(`- ${KINDS[t.kind].name} table "${t.name}": ${t.datasets.length} data set${t.datasets.length === 1 ? '' : 's'} (${t.datasets.map((d) => d.title).join(', ')}), ${usedRows(t)} rows`);
  for (const a of p.analyses) lines.push(`- Analysis "${a.name}"`);
  for (const g of p.graphs) lines.push(`- Graph "${g.name}"`);
  if (p.layouts?.length) lines.push(`- ${p.layouts.length} layout${p.layouts.length === 1 ? '' : 's'} (not read here)`);
  return lines.join('\n');
}

/** The table of a graph, for callers that only have the graph. */
export function tableOf(p: Project, g: Graph): DataTable | undefined {
  return p.tables.find((t) => t.id === g.tableId);
}
