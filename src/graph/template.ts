import type { DataTable, Graph, GraphOptions, SeriesStyle } from '../model/types';
import { msg } from '../i18n';

/** Options that describe a graph's data or words rather than its look; a template never copies them. */
const OWN: (keyof GraphOptions)[] = [
  'title', 'xTitle', 'yTitle', 'y2Title', 'comparisonsFrom', 'fitFrom', 'hiddenPairs', 'notes',
  'yMin', 'yMax', 'yStep', 'xMin', 'xMax', 'xStep', 'yBreak', 'binWidth', 'series', 'style', 'refLine',
  'hiddenPoints', 'legendMoved', 'fromResults', 'view', 'bubble', 'volcano', 'multi', 'xLabels', 'yTicks', 'yTickLabels', 'xTicks', 'xTickLabels',
];

/**
 * The look of `src` as options for `dst`: size, text, palette, markers, error bars, legend,
 * axis scale and number format. The graph type comes along only between tables of the same
 * kind, and per-data-set colors, shapes and fills are matched by position.
 */
export function lookFrom(src: Graph, srcTable: DataTable | undefined, dstTable: DataTable): Partial<GraphOptions> {
  const out: Partial<GraphOptions> = {};
  for (const [k, v] of Object.entries(src.options) as [keyof GraphOptions, unknown][]) {
    if (!OWN.includes(k)) (out as Record<string, unknown>)[k] = v;
  }
  if (srcTable && srcTable.kind === dstTable.kind) out.style = src.options.style;
  if (srcTable && src.options.series) {
    const series: Record<string, SeriesStyle> = {};
    dstTable.datasets.forEach((d, i) => {
      const st = src.options.series?.[srcTable.datasets[i]?.id ?? ''];
      if (!st) return;
      // Whether a data set is shown, or on the right axis, belongs to the data, not the look.
      const { hidden: _h, rightAxis: _r, ...look } = st;
      if (Object.keys(look).length) series[d.id] = look;
    });
    out.series = series;
  }
  return out;
}

/** Parts of a look that the template picker copies or leaves, each with the options it covers. */
export type TemplateGroup = 'type' | 'size' | 'text' | 'colors' | 'lines' | 'axes' | 'ranges' | 'legend' | 'titles' | 'other';

export const TEMPLATE_GROUPS: { id: TemplateGroup; label: string; keys: (keyof GraphOptions)[]; on: boolean }[] = [
  { id: 'type', label: msg('Graph type'), keys: ['style'], on: true },
  { id: 'size', label: msg('Size'), keys: ['widthMm', 'heightMm'], on: true },
  { id: 'text', label: msg('Font and text sizes'), keys: ['fontFamily', 'fontPt', 'titlePt'], on: true },
  { id: 'colors', label: msg('Colors and markers'), keys: ['palette', 'markerScale', 'series'], on: true },
  { id: 'lines', label: msg('Lines and error bars'), keys: ['errorBar', 'showPoints', 'lineWidth', 'lineDash', 'errorWidth', 'capWidth', 'lineWithFit', 'lineWithFitDash'], on: true },
  { id: 'axes', label: msg('Axis scales and numbers'), keys: ['yFromZero', 'xLog', 'yLog', 'numFormat', 'yMinor', 'xMinor', 'zeroLine'], on: true },
  { id: 'ranges', label: msg('Axis ranges and ticks'), keys: ['yMin', 'yMax', 'yStep', 'xMin', 'xMax', 'xStep', 'yTicks', 'yTickLabels', 'xTicks', 'xTickLabels', 'yBreak'], on: false },
  { id: 'legend', label: msg('Legend'), keys: ['legend', 'legendPos'], on: true },
  { id: 'titles', label: msg('Titles'), keys: ['title', 'xTitle', 'yTitle', 'y2Title'], on: false },
  { id: 'other', label: msg('Everything else (labels on bars, bands, P value style)'), keys: [], on: true },
];

const GROUPED = new Set(TEMPLATE_GROUPS.flatMap((g) => g.keys));
/** Never copied, whatever is ticked: they belong to this graph's data and analyses. */
const NEVER: (keyof GraphOptions)[] = ['comparisonsFrom', 'fitFrom', 'hiddenPairs', 'notes', 'hiddenPoints', 'fromResults', 'view', 'bubble', 'volcano', 'multi', 'xLabels', 'binWidth', 'refLine', 'moved', 'legendMoved'];

/**
 * The parts of `src`'s look ticked in `groups`, as options for a graph of `dstTable`.
 * The graph type comes along only between tables of the same kind; per-data-set styles
 * are matched by position, never their hidden or right-axis flags.
 */
export function templatePatch(src: GraphOptions, srcTable: DataTable | undefined, dstTable: DataTable, groups: Set<TemplateGroup>, srcKind?: DataTable['kind']): Partial<GraphOptions> {
  const out: Record<string, unknown> = {};
  const kind = srcTable?.kind ?? srcKind;
  for (const g of TEMPLATE_GROUPS) {
    if (!groups.has(g.id)) continue;
    const keys = g.id === 'other' ? (Object.keys(src) as (keyof GraphOptions)[]).filter((k) => !GROUPED.has(k) && !NEVER.includes(k)) : g.keys;
    for (const k of keys) {
      if (k === 'series' || NEVER.includes(k)) continue;
      if (k === 'style' && kind !== dstTable.kind) continue;
      if (k in src) out[k] = src[k];
      else if (g.id !== 'other' && k !== 'style') out[k] = undefined;
    }
  }
  if (groups.has('colors') && src.series) {
    const series: Record<string, SeriesStyle> = {};
    dstTable.datasets.forEach((d, i) => {
      // A saved template keys its styles by position.
      const st = src.series?.[srcTable ? (srcTable.datasets[i]?.id ?? '') : String(i)];
      if (!st) return;
      const { hidden: _h, rightAxis: _r, ...look } = st;
      if (Object.keys(look).length) series[d.id] = look;
    });
    out.series = series;
  }
  return out as Partial<GraphOptions>;
}

/** A look saved in this browser, to use on graphs in any project. */
export interface SavedTemplate {
  id: string;
  name: string;
  /** The table type of the graph it was saved from, so the graph type comes along only to the same kind. */
  kind: DataTable['kind'];
  /** Options with per-data-set styles keyed by position ("0", "1", ...). */
  options: GraphOptions;
  savedAt: string;
}

const KEY = 'ldgraph.templates';

export function savedTemplates(): SavedTemplate[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function store(list: SavedTemplate[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or private mode: the template lasts for this visit only */
  }
}

/** Keep `g`'s look under `name`. Per-data-set styles are stored by position. */
export function saveTemplate(name: string, g: Graph, t: DataTable): SavedTemplate {
  const series: Record<string, SeriesStyle> = {};
  t.datasets.forEach((d, i) => {
    const st = g.options.series?.[d.id];
    if (st) series[String(i)] = st;
  });
  const keep: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(g.options)) if (!NEVER.includes(k as keyof GraphOptions) && k !== 'series') keep[k] = v;
  const tpl: SavedTemplate = { id: `tpl-${Date.now().toString(36)}`, name: name.trim() || 'My template', kind: t.kind, options: { ...(keep as unknown as GraphOptions), series }, savedAt: new Date().toISOString() };
  store([tpl, ...savedTemplates().filter((x) => x.name !== tpl.name)]);
  return tpl;
}

export function deleteTemplate(id: string) {
  store(savedTemplates().filter((x) => x.id !== id));
}
