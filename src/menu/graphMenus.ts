/**
 * Right-click menus for the parts of a graph: a data set, one point, an axis,
 * the legend, a significance bracket, a fitted curve and the title. GraphSVG
 * tags each part with data-el (and data-i, data-a, data-b, data-v, data-x).
 */
import { useStore } from '../model/store';
import type { AxisLook, DataTable, MovablePart, ErrorBarKind, PointLook, Graph, GraphOptions, LineDash, PaletteName, SeriesStyle, TextLook, TextPart } from '../model/types';
import { draws } from '../analysis/registry';
import { colorFor, NAMED_COLORS, PALETTES, SHAPE_NAMES, SHAPES, type Shape } from '../graph/palette';
import { fitCurve, modelName, QUICK_MODELS, suggestModel } from '../graph/quickFit';
import type { ModelId } from '../stats/nonlinear';
import { defaultGraphOptions, letter } from '../model/factory';
import { MAX_MM, MIN_MM, WIDTH_SNAPS } from '../graph/resize';
import { pairKey } from '../graph/GraphSVG';
import { isExcluded, setExcluded } from '../model/edit';
import { SEP, type MenuEntry, type MenuSource, type MenuSub, type QuickControl, type QuickGroup } from './model';
import { clampPt, DEFAULT_FONT, fontInfo, FONTS, MAX_PT, MIN_PT, stepSize, TEXT_SIZES } from '../graph/fonts';
import { currentType, typeStates, type TypeState } from '../graph/graphTypes';
import { msg, t as tr } from '../i18n';

export interface GraphMenuContext {
  graph: Graph;
  table: DataTable;
  set: (patch: Partial<GraphOptions>) => void;
  /** Open the Format panel at a section ("axes", "datasets", "titles", "significance", "legend"), optionally focusing a field. */
  openFormat: (section?: string, field?: string) => void;
  /** The graph reads its table through a step, so its points are not the table's cells. */
  viewed?: boolean;
  /** Open the custom range and ticks dialog for an axis. */
  openAxis?: (axis: 'x' | 'y') => void;
}

/**
 * "Font" and "Text size" for a graph, each item drawn in its own face or showing its size.
 * `which` picks the size it changes: the labels and ticks, or the graph title.
 */
export function textMenus(o: GraphOptions, set: (patch: Partial<GraphOptions>) => void, other: () => void, which: 'text' | 'title' = 'text'): MenuSource {
  const cur = which === 'title' ? (o.titlePt ?? +(((o.fontPt ?? 8) + 1) * 1.1).toFixed(1)) : (o.fontPt ?? 8);
  const apply = (pt: number) => set(which === 'title' ? { titlePt: clampPt(pt) } : { fontPt: clampPt(pt) });
  return [
    {
      kind: 'sub',
      label: msg('Font'),
      value: fontInfo(o.fontFamily).name,
      items: FONTS.map((f) => ({ label: f.name, font: f.css, role: 'radio' as const, checked: fontInfo(o.fontFamily).id === f.id, run: () => set({ fontFamily: f.id === DEFAULT_FONT ? undefined : f.id }) })),
    },
    {
      kind: 'sub',
      label: which === 'title' ? msg('Title size') : msg('Text size'),
      value: `${cur} pt`,
      items: [
        ...TEXT_SIZES.map((pt) => ({ label: `${pt} pt`, role: 'radio' as const, checked: cur === pt, run: () => apply(pt) })),
        SEP,
        { label: msg('Larger'), disabled: cur >= MAX_PT && msg('This is the largest size'), run: () => apply(stepSize(cur, 1)) },
        { label: msg('Smaller'), disabled: cur <= MIN_PT && msg('This is the smallest size'), run: () => apply(stepSize(cur, -1)) },
        { label: msg('Other size…'), run: other },
      ],
    },
  ];
}

export interface GraphTarget {
  el: string;
  i?: number;
  a?: number;
  b?: number;
  v?: number;
  x?: number;
  /** A table row (pie slices and their legend entries). */
  row?: number;
  /** An excluded value's row and replicate. */
  r?: number;
  k?: number;
  /** Set when the click was on an axis title rather than its ticks. */
  title?: 'x' | 'y';
}

export function graphTarget(target: EventTarget | null): GraphTarget | null {
  const node = target instanceof Element ? target.closest<SVGElement | HTMLElement>('[data-el]') : null;
  if (!node) return null;
  const n = (k: string) => (node.dataset[k] !== undefined ? Number(node.dataset[k]) : undefined);
  const el = node.dataset.el === 'y-title' ? 'axis-y' : node.dataset.el!;
  const title = node.dataset.el === 'y-title' || node.dataset.el === 'y2-title' ? 'y' : node.dataset.el === 'axis-x' && node.tagName.toLowerCase() === 'text' ? 'x' : undefined;
  return { el, i: n('i'), a: n('a'), b: n('b'), v: n('v'), x: n('x'), row: n('row'), r: n('r'), k: n('k'), ...(title ? { title } : {}) };
}

function setTitle(t: DataTable, i: number) {
  return t.datasets[i]?.title || `Data set ${letter(i)}`;
}

/** Change one data set's style; an empty style is removed. */
function patchSeries(ctx: GraphMenuContext, i: number, patch: Partial<SeriesStyle>): Partial<GraphOptions> {
  const id = ctx.table.datasets[i]?.id;
  if (!id) return {};
  const series = { ...(ctx.graph.options.series ?? {}) };
  const next: SeriesStyle = { ...(series[id] ?? {}), ...patch };
  for (const k of Object.keys(next) as (keyof SeriesStyle)[]) if (next[k] === undefined || next[k] === false) delete next[k];
  if (Object.keys(next).length) series[id] = next;
  else delete series[id];
  return { series };
}

export function seriesStyle(g: Graph, t: DataTable, i: number): { color: string; shape: Shape; open: boolean; hidden: boolean } {
  const st = g.options.series?.[t.datasets[i]?.id ?? ''];
  return { color: st?.color ?? colorFor(g.options.palette, i), shape: st?.shape ?? SHAPES[i % SHAPES.length], open: !!st?.open, hidden: !!st?.hidden };
}

/** Where a graph's numbers come from: its data table, or for a graph of results, the results. */
function showData(g: Graph, t: DataTable) {
  const pick = g.options.fromResults;
  const s = useStore.getState();
  return pick
    ? { label: msg('Show in the results'), run: () => s.select({ kind: 'analysis', id: pick.analysisId }) }
    : { label: msg('Show in the data table'), run: () => s.select({ kind: 'table', id: t.id }) };
}

function hasMarkers(g: Graph, t: DataTable) {
  if (t.kind === 'parts' || t.kind === 'survival' || t.kind === 'contingency') return false;
  if (t.kind === 'xy') return true;
  return g.options.showPoints && g.options.style !== 'box';
}

/** Thicknesses offered for lines and error bars, in points. */
export const LINE_WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
/** Line patterns, in menu order. */
export const LINE_DASHES: { id: LineDash; label: string }[] = [
  { id: 'solid', label: msg('Solid') },
  { id: 'dash', label: msg('Dashed') },
  { id: 'dot', label: msg('Dotted') },
  { id: 'dashdot', label: msg('Dash-dot') },
  { id: 'long', label: msg('Long dashes') },
];
/** Cap widths offered for error bars, in points (0: no caps). */
export const CAP_WIDTHS = [0, 2, 3, 4.5, 6, 8, 10];

/** Whether a graph draws connecting lines or fitted curves for its data sets. */
export function hasLines(g: Graph, t: DataTable) {
  return t.kind === 'xy' && (g.options.style === 'points-line' || g.options.style === 'area' || !!g.options.fitFrom);
}
/** Whether a graph draws error bars. */
export function hasErrorBars(g: Graph, t: DataTable) {
  if (g.options.errorBar === 'none' && !t.xErr) return false;
  return t.kind === 'xy' || (t.kind === 'column' && !['box', 'violin', 'before-after', 'histogram', 'heatmap', 'volcano', 'bubble', 'forest', 'splom', 'parallel', 'cellplot', 'ternary', 'scatter3d', 'contour', 'map'].includes(g.options.style));
}

/** Whether a graph's kind can draw error bars at all (whatever the graph's own choice is). */
function canErrorBars(g: Graph, t: DataTable) {
  if (t.kind === 'xy' || t.kind === 'grouped') return true;
  return t.kind === 'column' && !['box', 'violin', 'before-after', 'histogram', 'heatmap', 'volcano', 'bubble', 'splom', 'parallel', 'cellplot', 'ternary', 'scatter3d', 'contour', 'map'].includes(g.options.style);
}

/** The effective line and error bar settings of one data set (its own, else the graph's). */
export function lineStyleOf(g: Graph, t: DataTable, i: number) {
  const st = g.options.series?.[t.datasets[i]?.id ?? ''];
  const o = g.options;
  return {
    width: st?.lineWidth ?? o.lineWidth ?? 1.1,
    dash: st?.dash ?? o.lineDash ?? 'solid',
    errorWidth: st?.errorWidth ?? o.errorWidth ?? 0.8,
    capWidth: st?.capWidth ?? o.capWidth,
  };
}

const ERR_KINDS: { id: ErrorBarKind | ''; label: string }[] = [
  { id: '', label: msg('Same as the graph') },
  { id: 'sd', label: msg('SD') },
  { id: 'sem', label: msg('SEM') },
  { id: 'ci95', label: msg('95% CI') },
  { id: 'none', label: msg('None') },
];
const ERR_DIRS: { id: 'both' | 'up' | 'down'; label: string }[] = [
  { id: 'both', label: msg('Both ways') },
  { id: 'up', label: msg('Above only') },
  { id: 'down', label: msg('Below only') },
];

/** Line, dash, error bar and cap submenus for one data set. */
function lineItems(ctx: GraphMenuContext, i: number): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const cur = lineStyleOf(g, t, i);
  const own = g.options.series?.[t.datasets[i]?.id ?? ''];
  return [
    hasLines(g, t) && {
      kind: 'sub',
      label: msg('Line thickness'),
      value: `${cur.width} pt`,
      items: LINE_WIDTHS.map((w) => ({ label: `${w} pt`, role: 'radio' as const, checked: cur.width === w, run: () => set(patchSeries(ctx, i, { lineWidth: w })) })),
    },
    hasLines(g, t) && {
      kind: 'sub',
      label: msg('Line pattern'),
      value: tr(LINE_DASHES.find((d) => d.id === cur.dash)!.label),
      items: LINE_DASHES.map((d) => ({ label: d.label, role: 'radio' as const, checked: cur.dash === d.id, run: () => set(patchSeries(ctx, i, { dash: d.id === 'solid' && !g.options.lineDash ? undefined : d.id })) })),
    },
    hasErrorBars(g, t) && {
      kind: 'sub',
      label: msg('Error bar thickness'),
      value: `${cur.errorWidth} pt`,
      items: LINE_WIDTHS.map((w) => ({ label: `${w} pt`, role: 'radio' as const, checked: cur.errorWidth === w, run: () => set(patchSeries(ctx, i, { errorWidth: w })) })),
    },
    hasErrorBars(g, t) && {
      kind: 'sub',
      label: msg('Error bar caps'),
      value: cur.capWidth === undefined ? tr('Automatic') : cur.capWidth === 0 ? tr('None') : `${cur.capWidth} pt`,
      items: [
        { label: msg('Automatic'), role: 'radio' as const, checked: cur.capWidth === undefined, run: () => set(patchSeries(ctx, i, { capWidth: undefined })) },
        ...CAP_WIDTHS.map((w) => ({ label: w === 0 ? msg('None') : `${w} pt`, role: 'radio' as const, checked: cur.capWidth === w, run: () => set(patchSeries(ctx, i, { capWidth: w })) })),
      ],
    },
    canErrorBars(g, t) && {
      kind: 'sub',
      label: msg('Error bars for this data set'),
      value: tr(ERR_KINDS.find((k) => k.id === (own?.errorBar ?? ''))!.label),
      items: ERR_KINDS.map((k) => ({ label: k.label, role: 'radio' as const, checked: (own?.errorBar ?? '') === k.id, run: () => set(patchSeries(ctx, i, { errorBar: k.id || undefined })) })),
    },
    canErrorBars(g, t) && {
      kind: 'sub',
      label: msg('Error bar direction'),
      value: tr(ERR_DIRS.find((k) => k.id === (own?.errorDir ?? 'both'))!.label),
      items: ERR_DIRS.map((k) => ({ label: k.label, role: 'radio' as const, checked: (own?.errorDir ?? 'both') === k.id, run: () => set(patchSeries(ctx, i, { errorDir: k.id === 'both' ? undefined : k.id })) })),
    },
  ];
}

/** The hidden-points style key of a right-clicked point ("set:row:rep", or "set:row" for a mean), if it has one. */
export function pointKeyOf(t: DataTable, tgt: GraphTarget): string | null {
  if (tgt.i === undefined || tgt.v === undefined) return null;
  const ds = t.datasets[tgt.i];
  if (!ds) return null;
  const cell = pointCell(t, tgt.i, tgt.v, tgt.x);
  const row = cell ? cell[0] : t.x.findIndex((xv) => xv === tgt.x);
  if (row < 0) return null;
  return cell ? `${ds.id}:${cell[0]}:${cell[1]}` : `${ds.id}:${row}`;
}

/** One point's own color, shape and label on this graph (the table is not changed). */
function pointLookItems(ctx: GraphMenuContext, key: string, i: number, row: number, v: number, x?: number): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const all = g.options.pointLook ?? {};
  const cur: PointLook = all[key] ?? {};
  const put = (p: Partial<PointLook>) => {
    const next: PointLook = { ...cur, ...p };
    for (const k of Object.keys(next) as (keyof PointLook)[]) if (!next[k]) delete next[k];
    const looks = { ...all };
    if (Object.keys(next).length) looks[key] = next;
    else delete looks[key];
    set({ pointLook: Object.keys(looks).length ? looks : undefined });
  };
  const st = seriesStyle(g, t, i);
  const rowTitle = t.rowTitles?.[row]?.trim();
  const valueText = x !== undefined && t.kind === 'xy' ? `(${x}, ${+v.toPrecision(4)})` : `${+v.toPrecision(4)}`;
  return [
    SEP,
    { kind: 'heading', label: msg('This point only') },
    {
      kind: 'sub',
      label: msg('Point color'),
      swatch: cur.color ?? st.color,
      items: [
        { label: msg('Same as its data set'), swatch: st.color, role: 'radio' as const, checked: !cur.color, run: () => put({ color: undefined }) },
        ...NAMED_COLORS.map((c) => ({ label: c.name, swatch: c.color, role: 'radio' as const, checked: cur.color?.toUpperCase() === c.color.toUpperCase(), run: () => put({ color: c.color }) })),
      ],
    },
    {
      kind: 'sub',
      label: msg('Point shape'),
      marker: { shape: cur.shape ?? st.shape, color: cur.color ?? st.color, open: st.open },
      items: [
        { label: msg('Same as its data set'), role: 'radio' as const, checked: !cur.shape, run: () => put({ shape: undefined }) },
        ...SHAPES.map((sh) => ({ label: SHAPE_NAMES[sh], marker: { shape: sh, color: cur.color ?? st.color, open: st.open }, role: 'radio' as const, checked: cur.shape === sh, run: () => put({ shape: sh }) })),
      ],
    },
    {
      kind: 'sub',
      label: msg('Point label'),
      value: cur.label ?? tr('None'),
      items: [
        { label: msg('None'), role: 'radio' as const, checked: !cur.label, run: () => put({ label: undefined }) },
        { label: tr('Its value: {v}', { v: valueText }), role: 'radio' as const, checked: cur.label === valueText, run: () => put({ label: valueText }) },
        rowTitle && { label: tr('Its row title: {v}', { v: rowTitle }), role: 'radio' as const, checked: cur.label === rowTitle, run: () => put({ label: rowTitle }) },
      ].filter(Boolean) as MenuEntry[],
    },
    Object.keys(cur).length > 0 && { label: msg('Reset this point'), run: () => put({ color: undefined, shape: undefined, label: undefined }) },
  ];
}

const SET_MARKER_SCALES = [0.6, 0.8, 1, 1.3, 1.6, 2];
const FILL_LEVELS = [1, 0.75, 0.5, 0.25, 0];

/** The fitted curve's own thickness and pattern, apart from the data set's connecting line. */
export function fitStyleItems(ctx: GraphMenuContext, i: number): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const own = g.options.series?.[t.datasets[i]?.id];
  const line = lineStyleOf(g, t, i);
  const width = own?.fitWidth ?? line.width;
  const dash = own?.fitDash ?? line.dash;
  return [
    {
      kind: 'sub',
      label: msg('Curve thickness'),
      value: `${width} pt`,
      items: LINE_WIDTHS.map((w) => ({ label: `${w} pt`, role: 'radio' as const, checked: width === w, run: () => set(patchSeries(ctx, i, { fitWidth: w })) })),
    },
    {
      kind: 'sub',
      label: msg('Curve pattern'),
      value: tr(LINE_DASHES.find((d) => d.id === dash)!.label),
      items: LINE_DASHES.map((d) => ({ label: d.label, role: 'radio' as const, checked: dash === d.id, run: () => set(patchSeries(ctx, i, { fitDash: d.id })) })),
    },
  ];
}

function seriesItems(ctx: GraphMenuContext, i: number): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const cur = seriesStyle(g, t, i);
  const others = t.datasets.map((_, k) => k).filter((k) => k !== i && !seriesStyle(g, t, k).hidden);
  const shapeOwner = (sh: Shape) => others.find((k) => seriesStyle(g, t, k).shape === sh);
  const visible = t.datasets.filter((_, k) => !seriesStyle(g, t, k).hidden).length;
  return [
    { label: tr('Format {name}…', { name: setTitle(t, i) }), primary: true, run: () => ctx.openFormat('datasets', `ds-${i}`) },
    SEP,
    {
      kind: 'sub',
      label: msg('Color'),
      swatch: cur.color,
      items: [
        ...NAMED_COLORS.map((c) => ({
          label: c.name,
          swatch: c.color,
          role: 'radio' as const,
          checked: cur.color.toUpperCase() === c.color.toUpperCase(),
          run: () => set(patchSeries(ctx, i, { color: c.color.toUpperCase() === colorFor(g.options.palette, i).toUpperCase() ? undefined : c.color })),
        })),
        SEP,
        { label: msg('Palette color'), swatch: colorFor(g.options.palette, i), run: () => set(patchSeries(ctx, i, { color: undefined })) },
        { label: msg('Your own color…'), run: () => ctx.openFormat('colors', 'palette') },
      ],
    },
    hasMarkers(g, t) && {
      kind: 'sub',
      label: msg('Marker shape'),
      marker: { shape: cur.shape, color: cur.color, open: cur.open },
      items: SHAPES.map((sh) => {
        const owner = shapeOwner(sh);
        return {
          label: SHAPE_NAMES[sh],
          marker: { shape: sh, color: owner !== undefined && cur.shape !== sh ? '#A9A6C6' : cur.color, open: cur.open },
          role: 'radio' as const,
          checked: cur.shape === sh,
          disabled: owner !== undefined && cur.shape !== sh ? `${setTitle(t, owner)} uses this shape. Every data set keeps its own.` : false,
          run: () => set(patchSeries(ctx, i, { shape: sh === SHAPES[i % SHAPES.length] ? undefined : sh })),
        };
      }),
    },
    hasMarkers(g, t) && { label: msg('Open markers'), role: 'checkbox', checked: cur.open, run: () => set(patchSeries(ctx, i, { open: !cur.open })) },
    hasMarkers(g, t) && {
      kind: 'sub',
      label: msg('Marker size'),
      value: `${Math.round((g.options.series?.[t.datasets[i]?.id]?.markerScale ?? 1) * 100)}%`,
      items: SET_MARKER_SCALES.map((k) => ({ label: `${Math.round(k * 100)}%`, role: 'radio' as const, checked: (g.options.series?.[t.datasets[i]?.id]?.markerScale ?? 1) === k, run: () => set(patchSeries(ctx, i, { markerScale: k === 1 ? undefined : k })) })),
    },
    {
      kind: 'sub',
      label: msg('Fill'),
      value: g.options.series?.[t.datasets[i]?.id]?.fillOpacity == null ? tr('Automatic') : `${Math.round(g.options.series?.[t.datasets[i]?.id]!.fillOpacity! * 100)}%`,
      items: [
        { label: msg('Automatic'), role: 'radio' as const, checked: g.options.series?.[t.datasets[i]?.id]?.fillOpacity == null, run: () => set(patchSeries(ctx, i, { fillOpacity: undefined })) },
        ...FILL_LEVELS.map((f) => ({ label: f === 0 ? msg('Clear') : `${Math.round(f * 100)}%`, role: 'radio' as const, checked: g.options.series?.[t.datasets[i]?.id]?.fillOpacity === f, run: () => set(patchSeries(ctx, i, { fillOpacity: f })) })),
      ],
    },
    ...lineItems(ctx, i),
    ...(t.kind === 'xy' && g.options.fitFrom ? fitStyleItems(ctx, i) : []),
    {
      label: msg('Hide data set on this graph'),
      role: 'checkbox',
      checked: cur.hidden,
      disabled: !cur.hidden && visible <= 1 ? msg('The graph needs at least one data set') : false,
      run: () => set(patchSeries(ctx, i, { hidden: !cur.hidden })),
    },
    SEP,
    showData(g, t),
  ];
}

/** Find the table cell a drawn point came from. */
export function pointCell(t: DataTable, i: number, v: number, x?: number): [number, number] | null {
  const d = t.datasets[i];
  if (!d) return null;
  for (let r = 0; r < d.values.length; r++) {
    if (x !== undefined && t.x[r] !== x) continue;
    for (let k = 0; k < d.values[r].length; k++) if (d.values[r][k] === v && !isExcluded(d, r, k)) return [r, k];
  }
  return null;
}

function niceSteps(t: number): number[] {
  // The 1-2-5 steps around the current tick step.
  const e = Math.floor(Math.log10(t));
  const all = [-1, 0, 1].flatMap((d) => [1, 2, 5].map((m) => Number((m * 10 ** (e + d)).toPrecision(6))));
  const at = all.findIndex((s) => s >= t * 0.99);
  return all.slice(Math.max(0, at - 2), at + 3);
}

function axisStepItems(current: number | null | undefined, autoStep: number, apply: (v: number | null) => void): MenuSource {
  return [
    { label: msg('Automatic'), role: 'radio', checked: !current, run: () => apply(null) },
    ...niceSteps(autoStep > 0 ? autoStep : 1).map((s) => ({ label: tr('Every {n}', { n: s }), role: 'radio' as const, checked: current === s, run: () => apply(s) })),
  ];
}

/** Tick step currently drawn on an axis, read from the rendered tick labels' spacing. */
function drawnStep(svg: SVGSVGElement | null, axis: 'y' | 'x'): number {
  const texts = [...(svg?.querySelectorAll(`[data-el="axis-${axis}"] text`) ?? [])]
    .map((n) => Number((n.textContent ?? '').replace('−', '-')))
    .filter(Number.isFinite);
  const vals = [...new Set(texts)].sort((a, b) => a - b);
  return vals.length > 1 ? vals[1] - vals[0] : 1;
}

/** The legend's look with some fields changed; empty looks are dropped. */
export function legendPatch(o: GraphOptions, p: Partial<NonNullable<GraphOptions['legendLook']>>): GraphOptions['legendLook'] {
  const next = { ...(o.legendLook ?? {}), ...p };
  for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined || next[k] === false) delete next[k];
  return Object.keys(next).length ? next : undefined;
}

function legendItems(ctx: GraphMenuContext): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const o = g.options;
  const s = useStore.getState();
  return [
    {
      kind: 'sub',
      label: msg('Legend position'),
      items: [
        { label: msg('Right of the graph'), role: 'radio', checked: o.legendPos !== 'top', run: () => set({ legendPos: 'right' }) },
        { label: msg('Above the graph'), role: 'radio', checked: o.legendPos === 'top', run: () => set({ legendPos: 'top' }) },
      ],
    },
    { label: msg('Hide legend'), run: () => set({ legend: false }) },
    SEP,
    { label: msg('Box round the legend'), role: 'checkbox', checked: !!o.legendLook?.frame, run: () => set({ legendLook: legendPatch(o, { frame: !o.legendLook?.frame }) }) },
    o.legendPos !== 'top' && {
      kind: 'sub',
      label: msg('Legend columns'),
      value: String(o.legendLook?.columns ?? 1),
      items: [1, 2, 3, 4].map((n) => ({ label: String(n), role: 'radio' as const, checked: (o.legendLook?.columns ?? 1) === n, run: () => set({ legendLook: legendPatch(o, { columns: n === 1 ? undefined : n }) }) })),
    },
    {
      kind: 'sub',
      label: msg('Legend text size'),
      value: o.legendLook?.pt ? `${o.legendLook.pt} pt` : tr('Same as the graph'),
      items: [
        { label: msg('Same as the graph'), role: 'radio' as const, checked: !o.legendLook?.pt, run: () => set({ legendLook: legendPatch(o, { pt: undefined }) }) },
        ...TEXT_SIZES.map((pt) => ({ label: `${pt} pt`, role: 'radio' as const, checked: o.legendLook?.pt === pt, run: () => set({ legendLook: legendPatch(o, { pt }) }) })),
      ],
    },
    SEP,
    ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
    SEP,
    g.options.fromResults ? showData(g, t) : { label: msg('Edit labels in the data table'), run: () => s.select({ kind: 'table', id: t.id }) },
  ];
}

export function graphElementMenu(ctx: GraphMenuContext, tgt: GraphTarget, svg: SVGSVGElement | null): MenuSource | null {
  const items = elementItems(ctx, tgt, svg);
  // A label dragged from its usual place can be put back.
  const part = (
    {
      title: 'title', legend: 'legend', 'legend-item': 'legend', bracket: 'brackets', 'axis-x': 'xTitle', 'axis-y': 'yTitle',
      'y2-title': 'y2Title', equation: 'equation', 'at-risk': 'atRisk', 'row-labels': 'rowLabels', values: 'values',
    } as const
  )[tgt.el as 'title'];
  const centers = part && svg ? centerItems(ctx, part, svg) : [];
  const moved = part && ctx.graph.options.moved?.[part];
  if (!items) return items;
  if (!moved) return centers.length ? [...items, SEP, ...centers] : items;
  const rest = { ...ctx.graph.options.moved };
  delete rest[part];
  const names = {
    title: msg('Put the title back in place'),
    legend: msg('Put the legend back in place'),
    brackets: msg('Put the brackets back in place'),
    xTitle: msg('Put the X axis title back in place'),
    yTitle: msg('Put the Y axis title back in place'),
    y2Title: msg('Put the right Y axis title back in place'),
    equation: msg('Put the equation back in place'),
    atRisk: msg('Put the number at risk back in place'),
    rowLabels: msg('Put the row labels back in place'),
    values: msg('Put the values back in place'),
  };
  return [...items, SEP, ...centers, { label: tr(names[part]), run: () => ctx.set({ moved: rest }) }];
}

/** Where each movable part is drawn, and which ways it can be centered on the plot. */
const CENTER_PARTS: Partial<Record<MovablePart, { sel: string; across: boolean; upDown: boolean }>> = {
  title: { sel: '[data-el="title"]', across: true, upDown: false },
  legend: { sel: '[data-el="legend"]', across: true, upDown: true },
  xTitle: { sel: 'text[data-el="axis-x"]', across: true, upDown: false },
  yTitle: { sel: '[data-el="y-title"]', across: false, upDown: true },
  y2Title: { sel: '[data-el="y2-title"]', across: false, upDown: true },
  equation: { sel: '[data-el="equation"]', across: true, upDown: true },
};

/**
 * "Center over the plot" and "Center beside the plot": move a label so its middle lines up with
 * the plot area's middle, across or up and down, keeping the other direction as it is.
 */
export function centerItems(ctx: GraphMenuContext, part: MovablePart, svg: SVGSVGElement): MenuSource {
  const spec = CENTER_PARTS[part];
  if (!spec) return [];
  const node = svg.querySelector(spec.sel);
  const plot = svg.querySelector('[data-el="plot"]');
  if (!node || !plot) return [];
  const center = (axis: 'x' | 'y') => {
    const a = node.getBoundingClientRect();
    const b = plot.getBoundingClientRect();
    const box = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    if (!box.width || !box.height || !vb?.width || !vb?.height) return;
    const cur = ctx.graph.options.moved?.[part] ?? [0, 0];
    // Screen pixels to fractions of the graph (moved offsets are kept as fractions).
    const next: [number, number] =
      axis === 'x'
        ? [cur[0] + (b.left + b.width / 2 - (a.left + a.width / 2)) / box.width, cur[1]]
        : [cur[0], cur[1] + (b.top + b.height / 2 - (a.top + a.height / 2)) / box.height];
    const round = (v: number) => (Math.abs(v) < 1e-4 ? 0 : +v.toFixed(5));
    ctx.set({ moved: { ...ctx.graph.options.moved, [part]: [round(next[0]), round(next[1])] } });
  };
  return [
    spec.across && { label: msg('Center over the plot'), run: () => center('x') },
    spec.upDown && { label: msg('Center beside the plot'), run: () => center('y') },
  ];
}

function elementItems(ctx: GraphMenuContext, tgt: GraphTarget, svg: SVGSVGElement | null): MenuSource | null {
  const { graph: g, table: t, set } = ctx;
  const o = g.options;
  const s = useStore.getState();
  const related = s.project.analyses.filter((a) => a.tableId === t.id);
  const isXY = t.kind === 'xy';

  switch (tgt.el) {
    case 'series':
      return tgt.i === undefined ? null : seriesItems(ctx, tgt.i);
    case 'legend-item':
      // A legend entry stands for its data set, and also for the legend as a whole. Pie and
      // volcano legends have entries for rows or classes, which only the legend formats.
    {
      const key = tgt.i !== undefined ? `i${tgt.i}` : tgt.row !== undefined ? `r${tgt.row}` : null;
      const rest = { ...(o.legendMoved ?? {}) };
      if (key) delete rest[key];
      const back: MenuSource = key && o.legendMoved?.[key] ? [SEP, { label: msg('Put this entry back in its row'), run: () => set({ legendMoved: Object.keys(rest).length ? rest : undefined }) }] : [];
      return tgt.i === undefined ? [...legendItems(ctx), ...back] : [...seriesItems(ctx, tgt.i), SEP, ...legendItems(ctx), ...back];
    }
    case 'row-labels':
      return [
        { label: msg('Format data sets…'), primary: true, run: () => ctx.openFormat('datasets') },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
        SEP,
        o.fromResults ? showData(g, t) : { label: msg('Edit labels in the data table'), run: () => s.select({ kind: 'table', id: t.id }) },
      ];
    case 'values':
      return [
        { label: msg('Hide the values'), primary: true, run: () => set({ forestValues: false }) },
        !o.fromResults && t.kind !== 'contingency' && t.kind !== 'survival' && {
          kind: 'sub',
          label: msg('Error bars'),
          items: (
            [
              ['ci95', '95% CI'],
              ['sd', msg('SD')],
              ['sem', msg('SEM')],
            ] as const
          ).map(([v, label]) => ({ label, role: 'radio' as const, checked: o.errorBar === v, run: () => set({ errorBar: v }) })),
        },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
        SEP,
        showData(g, t),
      ];
    case 'y2-title':
      return [
        { label: msg('Edit right Y axis title'), primary: true, run: () => ctx.openFormat('titles', 'y2-title') },
        { label: msg('Hide title'), run: () => set({ y2Title: '' }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
      ];
    case 'equation':
      return [
        o.fitFrom && { label: msg('Go to the fit results'), primary: true, run: () => s.select({ kind: 'analysis', id: o.fitFrom! }) },
        { label: msg('Hide the equation'), run: () => set({ fitEquation: false }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
      ];
    case 'at-risk':
      return [
        { label: msg('Hide the number at risk'), primary: true, run: () => set({ atRisk: false }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
        SEP,
        showData(g, t),
      ];
    case 'ref-line':
      return [
        { label: o.style === 'forest' ? msg('Move the reference line…') : msg('Format cut-offs…'), primary: true, run: () => ctx.openFormat('type') },
        SEP,
        showData(g, t),
      ];
    case 'slice':
      return [
        { label: msg('Colors…'), primary: true, run: () => ctx.openFormat('colors', 'palette') },
        o.legend === false
          ? { label: msg('Show the legend'), run: () => set({ legend: true }) }
          : { label: msg('Hide legend'), run: () => set({ legend: false }) },
        SEP,
        showData(g, t),
      ];
    case 'point': {
      if (tgt.i === undefined || tgt.v === undefined) return null;
      const cell = ctx.viewed ? null : pointCell(t, tgt.i, tgt.v, tgt.x);
      if (ctx.viewed)
        return [
          { label: msg('Exclude this value'), disabled: msg('This graph is drawn through a step. Exclude values in the data table.'), run: () => {} },
          SEP,
          ...seriesItems(ctx, tgt.i),
        ];
      const ds = t.datasets[tgt.i];
      // A mean stands for its row: hiding it hides the row's values on this graph.
      const row = cell ? cell[0] : t.x.findIndex((xv) => xv === tgt.x);
      const key = ds && row >= 0 ? (cell ? `${ds.id}:${cell[0]}:${cell[1]}` : `${ds.id}:${row}`) : null;
      return [
        {
          label: msg('Hide this point'),
          badge: msg('graph only'),
          disabled: key ? false : msg('This point is drawn from several values. Hide them in the data table.'),
          run: () => key && set({ hiddenPoints: [...(o.hiddenPoints ?? []), key] }),
        },
        {
          label: cell ? msg('Exclude this value') : msg('Exclude this value (it is a mean)'),
          badge: msg('graph and analyses'),
          disabled: cell ? false : msg('This point is a mean. Exclude its values in the data table.'),
          run: () => cell && s.editTable(t.id, (tt) => setExcluded(tt, [[tgt.i!, cell[0], cell[1]]], true)),
        },
        ...(key ? pointLookItems(ctx, key, tgt.i, row, tgt.v, tgt.x) : []),
        SEP,
        ...seriesItems(ctx, tgt.i),
      ];
    }
    case 'excluded': {
      if (tgt.i === undefined || tgt.r === undefined || tgt.k === undefined) return null;
      const ds = t.datasets[tgt.i];
      return [
        { label: msg('Include this value again'), primary: true, run: () => s.editTable(t.id, (tt) => setExcluded(tt, [[tgt.i!, tgt.r!, tgt.k!]], false)) },
        ds && { label: msg('Hide this point'), badge: msg('graph only'), run: () => set({ hiddenPoints: [...(o.hiddenPoints ?? []), `${ds.id}:${tgt.r}:${tgt.k}`] }) },
        { label: msg('Show excluded values on the graph'), role: 'checkbox', checked: o.showExcluded !== false, run: () => set({ showExcluded: o.showExcluded === false ? undefined : false }) },
        SEP,
        ...seriesItems(ctx, tgt.i),
      ];
    }
    case 'axis-y': {
      const anyRange = o.yMin != null || o.yMax != null;
      return [
        { label: msg('Format Y axis…'), primary: true, run: () => ctx.openFormat('axes', 'y-min') },
        ctx.openAxis && { label: msg('Custom range and ticks…'), run: () => ctx.openAxis!('y') },
        SEP,
        t.kind !== 'survival' && { label: msg('Logarithmic scale'), role: 'checkbox', checked: !!o.yLog, run: () => set({ yLog: !o.yLog }) },
        t.kind !== 'survival' && !o.yLog && { label: msg('Start at zero'), role: 'checkbox', checked: o.yFromZero, run: () => set({ yFromZero: !o.yFromZero }) },
        !o.yLog && { kind: 'sub', label: msg('Tick spacing'), items: axisStepItems(o.yStep, o.yStep || drawnStep(svg, 'y'), (v) => set({ yStep: v })) },
        axisLookMenu(o, set, 'y'),
        anyRange && { label: msg('Automatic range'), run: () => set({ yMin: null, yMax: null }) },
        o.yTicks?.length && { label: msg('Automatic ticks'), run: () => set({ yTicks: null, yTickLabels: null }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
        SEP,
        { label: msg('Edit Y axis title'), run: () => ctx.openFormat('titles', 'y-title') },
      ];
    }
    case 'axis-x': {
      const anyRange = o.xMin != null || o.xMax != null;
      return [
        { label: isXY ? msg('Format X axis…') : msg('Edit X axis title'), primary: true, run: () => ctx.openFormat(isXY ? 'axes' : 'titles', isXY ? 'x-min' : 'x-title') },
        ctx.openAxis && !t.xDate && { label: isXY ? msg('Custom range and ticks…') : msg('Custom labels…'), run: () => ctx.openAxis!('x') },
        SEP,
        isXY && { label: msg('Logarithmic scale'), role: 'checkbox', checked: !!o.xLog, run: () => set({ xLog: !o.xLog }) },
        isXY && !o.xLog && { kind: 'sub', label: msg('Tick spacing'), items: axisStepItems(o.xStep, o.xStep || drawnStep(svg, 'x'), (v) => set({ xStep: v })) },
        axisLookMenu(o, set, isXY ? 'x' : null),
        isXY && anyRange && { label: msg('Automatic range'), run: () => set({ xMin: null, xMax: null }) },
        isXY && o.xTicks?.length && { label: msg('Automatic ticks'), run: () => set({ xTicks: null, xTickLabels: null }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'text-size')),
        isXY && SEP,
        isXY && { label: msg('Edit X axis title'), run: () => ctx.openFormat('titles', 'x-title') },
      ];
    }
    case 'legend':
      return legendItems(ctx);
    case 'bracket': {
      if (tgt.a === undefined || tgt.b === undefined) return null;
      const hidden = o.hiddenPairs ?? [];
      const cmp = related.filter((a) => draws(a.type) === 'comparisons');
      return [
        { label: tr('Hide {a} vs {b}', { a: setTitle(t, tgt.a), b: setTitle(t, tgt.b) }), primary: true, run: () => set({ hiddenPairs: [...hidden, pairKey(tgt.a!, tgt.b!)] }) },
        hidden.length > 0 && { label: hidden.length > 1 ? tr('Show {n} hidden comparisons', { n: hidden.length }) : tr('Show 1 hidden comparison'), run: () => set({ hiddenPairs: [] }) },
        SEP,
        {
          kind: 'sub',
          label: msg('Label'),
          items: [
            { label: msg('Stars (*, **, ***)'), role: 'radio', checked: o.pLabel !== 'p', run: () => set({ pLabel: 'stars' }) },
            { label: msg('P values'), role: 'radio', checked: o.pLabel === 'p', run: () => set({ pLabel: 'p' }) },
          ],
        },
        { label: msg('Also mark non-significant pairs (ns)'), role: 'checkbox', checked: o.showNs, run: () => set({ showNs: !o.showNs }) },
        cmp.length > 1 && {
          kind: 'sub',
          label: msg('Comparisons from'),
          items: cmp.map((a) => ({ label: a.name, role: 'radio' as const, checked: o.comparisonsFrom === a.id, run: () => set({ comparisonsFrom: a.id }) })),
        },
        SEP,
        o.comparisonsFrom && { label: msg('Go to the results'), run: () => s.select({ kind: 'analysis', id: o.comparisonsFrom! }) },
        { label: msg('Remove all brackets'), run: () => set({ comparisonsFrom: null }) },
      ];
    }
    case 'curve':
      return [
        o.fitFrom && { label: msg('Go to the fit results'), primary: true, run: () => s.select({ kind: 'analysis', id: o.fitFrom! }) },
        { label: msg('Hide fitted curves'), run: () => set({ fitFrom: null }) },
        t.kind === 'xy' && { label: msg('Also connect the data points'), role: 'checkbox', checked: !!o.lineWithFit, run: () => set({ lineWithFit: !o.lineWithFit, ...(o.style === 'points' && !o.lineWithFit ? { style: 'points-line' as const } : {}) }) },
        SEP,
        ...(tgt.i !== undefined ? seriesItems(ctx, tgt.i) : []),
      ];
    case 'title':
      return [
        { label: msg('Edit graph title'), primary: true, run: () => ctx.openFormat('titles', 'graph-title') },
        { label: msg('Hide title'), run: () => set({ title: '' }) },
        SEP,
        ...textMenus(o, set, () => ctx.openFormat('axes', 'title-size'), 'title'),
      ];
  }
  return null;
}

/**
 * "Change graph type" with every type that fits the table, each with its picture. The same
 * list as the Format panel and the new-graph dialog. Null when the table has only one type.
 */
export function graphTypeMenu(g: Graph, t: DataTable, set: (patch: Partial<GraphOptions>) => void): MenuSub | null {
  const all = typeStates(t);
  const cur = currentType(t, g.options);
  const viewed = !!g.options.view && g.options.view.kind !== t.kind;
  const item = (s: TypeState) => ({
    label: s.name,
    icon: s.icon,
    role: 'radio' as const,
    checked: cur === s.id && (s.state === 'step') === viewed,
    disabled: s.state === 'no' ? s.note : (false as const),
    run: () => {
      if (s.patch) set(s.patch);
    },
  });
  const group = (st: TypeState['state']) => all.filter((s) => s.state === st).map(item);
  const steps = group('step');
  const nos = group('no');
  return {
    kind: 'sub',
    label: msg('Change graph type'),
    // Fitting types, then the types that fit after a step, then a submenu of the rest, each
    // disabled with the reason it doesn't fit.
    items: [...group('fit'), SEP, ...steps, SEP, nos.length > 0 && { kind: 'sub', label: msg('Doesn’t fit this table'), items: nos }],
  };
}

/** Styles whose marks don't need a zero baseline, so fitting the axes may let Y start nearer the data. */
const FLOATING = new Set(['scatter', 'box', 'violin', 'before-after', 'points', 'points-line']);

/**
 * What "Fit axes to the data" changes: typed ranges are cleared, and on point, box and
 * violin graphs Y stops being held at zero. Bars, areas and histograms keep their zero
 * baseline, since a bar's length is its value. Null when the axes already follow the data.
 */
export function fitAxesPatch(o: GraphOptions): Partial<GraphOptions> | null {
  const patch: Partial<GraphOptions> = {};
  if (o.yMin != null || o.yMax != null || o.xMin != null || o.xMax != null) Object.assign(patch, { yMin: null, yMax: null, xMin: null, xMax: null });
  if (o.yFromZero && !o.yLog && FLOATING.has(o.style)) patch.yFromZero = false;
  return Object.keys(patch).length ? patch : null;
}

/**
 * The two "fit" commands on a graph's background menu (right-click, or long-press on a phone):
 * fit the axes to the data, and fit the whole graph to the window (Mod+0).
 */
export function fitItems(o: GraphOptions, set: (patch: Partial<GraphOptions>) => void, fitWindow: () => void): MenuSource {
  const patch = fitAxesPatch(o);
  return [
    {
      label: msg('Fit axes to the data'),
      disabled: !patch && msg('The axes already fit the data'),
      run: () => patch && set(patch),
    },
    { label: msg('Fit to the window'), shortcut: 'Mod+0', run: fitWindow },
  ];
}

/**
 * "Fit a curve" on an XY graph: the suggested model first, the common ones, then the full
 * dialog. With a curve already drawn, the same list changes its model, and the curve can be
 * shaded with its confidence band or taken off.
 */
export function fitCurveMenu(g: Graph, t: DataTable, more: () => void, datasetIds?: string[]): MenuSub | null {
  if (t.kind !== 'xy' || !t.datasets.length) return null;
  const s = useStore.getState();
  const fit = s.project.analyses.find((a) => a.id === g.options.fitFrom && a.tableId === t.id);
  const curModel = fit?.type === 'nonlin' ? fit.options.model : undefined;
  const suggested = suggestModel(t);
  const item = (id: ModelId) => ({
    label: modelName(id),
    role: 'radio' as const,
    checked: !datasetIds && curModel === id,
    run: () => fitCurve(g, t, id, datasetIds),
  });
  const set = (patch: Partial<GraphOptions>) => s.updateGraph(g.id, patch);
  return {
    kind: 'sub',
    label: datasetIds ? msg('Fit a curve to this data set') : fit ? msg('Fitted curve') : msg('Fit a curve'),
    items: [
      { kind: 'heading', label: fit && !datasetIds ? msg('Change the model') : msg('Suggested for this data') },
      { ...item(suggested), badge: msg('suggested') },
      SEP,
      ...QUICK_MODELS.filter((m) => m !== suggested).map(item),
      SEP,
      { label: msg('More models…'), run: more },
      !datasetIds && fit && SEP,
      !datasetIds && fit && { label: msg('Shade the 95% confidence band'), role: 'checkbox', checked: !!g.options.fitBand, run: () => set({ fitBand: !g.options.fitBand }) },
      !datasetIds && fit && { label: msg('Show the equation'), role: 'checkbox', checked: !!g.options.fitEquation, run: () => set({ fitEquation: !g.options.fitEquation }) },
      !datasetIds && fit && { label: msg('Go to the fit results'), run: () => s.select({ kind: 'analysis', id: fit.id }) },
      !datasetIds && fit && { label: msg('Remove the curve'), run: () => set({ fitFrom: null }) },
    ],
  };
}

/** "Colors": every palette, shown by its swatches, and a way to the per-data-set colors. */
export function colorsMenu(g: Graph, set: (patch: Partial<GraphOptions>) => void, own: () => void): MenuSub {
  return {
    kind: 'sub',
    label: msg('Colors'),
    items: [
      ...(Object.keys(PALETTES) as PaletteName[]).map((k) => ({
        label: PALETTES[k].label,
        swatches: PALETTES[k].colors.slice(0, 4),
        role: 'radio' as const,
        checked: g.options.palette === k,
        run: () => set({ palette: k }),
      })),
      SEP,
      { label: msg('Your own colors…'), run: own },
    ],
  };
}

/**
 * "Size": make the plot area square, the journal column widths, and the size a new graph of
 * this table starts at. `resize` applies a graph size; `square` squares the plot area.
 */
export function sizeMenu(g: Graph, t: DataTable, resize: (w: number, h: number) => void, square: () => void): MenuSub {
  const o = g.options;
  const def = defaultGraphOptions(t);
  return {
    kind: 'sub',
    label: msg('Size'),
    items: [
      { label: msg('Make square'), run: square },
      SEP,
      { kind: 'heading', label: msg('Journal widths') },
      ...WIDTH_SNAPS.map((w) => ({
        label: tr('{name}, {mm} mm', { name: tr(w.label), mm: w.mm }),
        role: 'radio' as const,
        checked: o.widthMm === w.mm,
        run: () => resize(w.mm, Math.max(MIN_MM, Math.min(MAX_MM, Math.round((o.heightMm * w.mm) / o.widthMm)))),
      })),
      SEP,
      {
        label: msg('Reset to the starting size'),
        disabled: o.widthMm === def.widthMm && o.heightMm === def.heightMm ? msg('The graph is at its starting size') : false,
        run: () => resize(def.widthMm, def.heightMm),
      },
    ],
  };
}

const MARKER_SCALES = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const stepIn = (list: number[], cur: number, dir: 1 | -1) => (dir > 0 ? list.find((v) => v > cur + 1e-9) : [...list].reverse().find((v) => v < cur - 1e-9));

/** Axis lines and plot area: gridlines, frame, tick direction and thickness, from an axis's right-click menu. */
function axisLookMenu(o: GraphOptions, set: (p: Partial<GraphOptions>) => void, grid: 'x' | 'y' | null): MenuSub {
  const a = o.axisLook ?? {};
  const put = (p: Partial<AxisLook>) => {
    const next: AxisLook = { ...a, ...p };
    for (const k of Object.keys(next) as (keyof AxisLook)[]) if (next[k] === undefined || next[k] === false) delete next[k];
    set({ axisLook: Object.keys(next).length ? next : undefined });
  };
  const ticks = [
    { id: 'out', label: msg('Out') },
    { id: 'in', label: msg('In') },
    { id: 'cross', label: msg('Across') },
    { id: 'none', label: msg('None') },
  ] as const;
  return {
    kind: 'sub',
    label: msg('Axis look'),
    items: [
      grid === 'y' && { label: msg('Gridlines across the plot'), role: 'checkbox', checked: !!a.grid, run: () => put({ grid: !a.grid }) },
      grid === 'x' && { label: msg('Gridlines up the plot'), role: 'checkbox', checked: !!a.xGrid, run: () => put({ xGrid: !a.xGrid }) },
      { label: msg('Frame round the plot'), role: 'checkbox', checked: !!a.frame, run: () => put({ frame: !a.frame }) },
      SEP,
      { kind: 'sub', label: msg('Tick marks'), items: ticks.map((k) => ({ label: k.label, role: 'radio' as const, checked: (a.ticks ?? 'out') === k.id, run: () => put({ ticks: k.id === 'out' ? undefined : k.id }) })) },
      { kind: 'sub', label: msg('Axis thickness'), items: [0.5, 0.8, 1, 1.5, 2, 3].map((w) => ({ label: `${w} pt`, role: 'radio' as const, checked: (a.width ?? 0.8) === w, run: () => put({ width: w === 0.8 ? undefined : w }) })) },
    ].filter(Boolean) as MenuEntry[],
  };
}

/** Which kind of text a right-click landed on, for its bold, italic and color. */
export function textPartOf(tgt: GraphTarget | null): TextPart | null {
  if (!tgt) return null;
  if (tgt.el === 'title') return 'title';
  if (tgt.title === 'y' || tgt.el === 'y-title' || tgt.el === 'y2-title') return 'yTitle';
  if (tgt.title === 'x') return 'xTitle';
  if (tgt.el === 'axis-x' || tgt.el === 'axis-y' || tgt.el === 'axis-y2') return 'ticks';
  if (tgt.el === 'legend' || tgt.el === 'legend-item') return 'legend';
  return null;
}

/**
 * The quick bar for a right-click on a graph: colors, marker shapes, line thickness and sizes
 * for a data set, or text size for words on the graph. `fresh` gives the graph as it is now,
 * since the bar stays open while it changes.
 */
export function graphQuickBar(fresh: () => GraphMenuContext | null, tgt: GraphTarget | null): () => QuickGroup[] {
  return () => {
    const ctx = fresh();
    if (!ctx) return [];
    const { graph: g, table: t, set } = ctx;
    const o = g.options;
    const groups: QuickGroup[] = [];
    const i = tgt?.i;
    const seriesTarget = i !== undefined && !!t.datasets[i] && tgt && ['series', 'point', 'legend-item', 'excluded', 'curve'].includes(tgt.el);
    if (seriesTarget && !ctx.viewed) {
      const cur = seriesStyle(g, t, i);
      const pal = colorFor(o.palette, i);
      const colors = [pal, ...NAMED_COLORS.map((c) => c.color).filter((c) => c.toUpperCase() !== pal.toUpperCase())].slice(0, 9);
      groups.push({
        label: msg('Color'),
        controls: colors.map((c, k) => ({
          kind: 'swatch' as const,
          label: k === 0 ? msg('Palette color') : (NAMED_COLORS.find((n) => n.color === c)?.name ?? c),
          color: c,
          on: cur.color.toUpperCase() === c.toUpperCase(),
          run: () => set(patchSeries(ctx, i, { color: k === 0 ? undefined : c })),
        })),
      });
      if (hasMarkers(g, t)) {
        const owner = (sh: Shape) => t.datasets.findIndex((_, k) => k !== i && !seriesStyle(g, t, k).hidden && seriesStyle(g, t, k).shape === sh);
        groups.push({
          label: msg('Marker shape'),
          controls: SHAPES.map((sh) => {
            const by = owner(sh);
            return {
              kind: 'marker' as const,
              label: SHAPE_NAMES[sh],
              shape: sh,
              color: by >= 0 && cur.shape !== sh ? '#A9A6C6' : cur.color,
              open: cur.open,
              on: cur.shape === sh,
              disabled: by >= 0 && cur.shape !== sh ? `${setTitle(t, by)} uses this shape. Every data set keeps its own.` : false,
              run: () => set(patchSeries(ctx, i, { shape: sh === SHAPES[i % SHAPES.length] ? undefined : sh })),
            };
          }),
        });
      }
      const sizes: QuickControl[] = [];
      if (hasLines(g, t)) {
        const w = lineStyleOf(g, t, i).width;
        const dn = stepIn(LINE_WIDTHS, w, -1);
        const up = stepIn(LINE_WIDTHS, w, 1);
        sizes.push({ kind: 'step', label: msg('Line'), value: `${w} pt`, dec: dn !== undefined ? () => set(patchSeries(ctx, i, { lineWidth: dn })) : undefined, inc: up !== undefined ? () => set(patchSeries(ctx, i, { lineWidth: up })) : undefined });
      }
      if (hasMarkers(g, t)) sizes.push(markerStep(o, set));
      if (sizes.length) groups.push({ label: msg('Sizes'), controls: sizes });
      // A point's own label, typed straight in.
      const pk = tgt.el === 'point' ? pointKeyOf(t, tgt) : null;
      if (pk) {
        const all = o.pointLook ?? {};
        const lk = all[pk] ?? {};
        groups.push({
          label: msg('Point label'),
          controls: [
            {
              kind: 'text',
              label: msg('Label'),
              value: lk.label ?? '',
              placeholder: msg('Type a label'),
              run: (v) => {
                const fresh2 = fresh()?.graph.options.pointLook ?? all;
                const cur2 = fresh2[pk] ?? {};
                const next: PointLook = { ...cur2, label: v.trim() || undefined };
                if (!next.label) delete next.label;
                const looks = { ...fresh2 };
                if (Object.keys(next).length) looks[pk] = next;
                else delete looks[pk];
                set({ pointLook: Object.keys(looks).length ? looks : undefined });
              },
            },
          ],
        });
      }
      return groups;
    }
    const titleLike = tgt?.el === 'title';
    const textLike = !tgt || ['title', 'y-title', 'y2-title', 'legend', 'axis-x', 'axis-y', 'axis-y2', 'legend-item', 'note', 'equation', 'plot', 'graph'].includes(tgt.el);
    if (textLike) {
      const which = titleLike ? 'title' : 'text';
      const cur = which === 'title' ? (o.titlePt ?? +(((o.fontPt ?? 8) + 1) * 1.1).toFixed(1)) : (o.fontPt ?? 8);
      const apply = (pt: number) => set(which === 'title' ? { titlePt: clampPt(pt) } : { fontPt: clampPt(pt) });
      const controls: QuickControl[] = [
        { kind: 'step', label: which === 'title' ? msg('Title') : msg('Text'), value: `${cur} pt`, dec: cur > MIN_PT ? () => apply(stepSize(cur, -1)) : undefined, inc: cur < MAX_PT ? () => apply(stepSize(cur, 1)) : undefined },
      ];
      if (!tgt && t.kind !== 'parts' && t.kind !== 'contingency') controls.push(markerStep(o, set));
      groups.push({ label: msg('Sizes'), controls });
      // Bold, italic and color for the kind of text that was clicked.
      const part = textPartOf(tgt);
      if (part) {
        const lk = o.textLook?.[part] ?? {};
        const boldNow = lk.bold ?? (part === 'title' || part === 'xTitle' || part === 'yTitle');
        const setLook = (patch: Partial<TextLook>) => set({ textLook: { ...o.textLook, [part]: { ...lk, ...patch } } });
        groups.push({
          label: msg('Style'),
          controls: [
            { kind: 'toggle', label: msg('Bold'), glyph: 'B', on: boldNow, run: () => setLook({ bold: !boldNow }) },
            { kind: 'toggle', label: msg('Italic'), glyph: 'I', on: !!lk.italic, run: () => setLook({ italic: !lk.italic || undefined }) },
          ],
        });
        const textColors = [{ color: '#000000', name: msg('Black') }, { color: '#555555', name: msg('Dark gray') }, ...NAMED_COLORS.slice(0, 6)];
        groups.push({
          label: msg('Text color'),
          controls: textColors.map((c, k) => ({
            kind: 'swatch' as const,
            label: c.name,
            color: c.color,
            on: (lk.color ?? '#000000').toUpperCase() === c.color.toUpperCase(),
            run: () => setLook({ color: k === 0 ? undefined : c.color }),
          })),
        });
      }
    }
    return groups;
  };
}

function markerStep(o: GraphOptions, set: (p: Partial<GraphOptions>) => void): QuickControl {
  const m = o.markerScale ?? 1;
  const dn = stepIn(MARKER_SCALES, m, -1);
  const up = stepIn(MARKER_SCALES, m, 1);
  return { kind: 'step', label: msg('Markers'), value: `${Math.round(m * 100)}%`, dec: dn !== undefined ? () => set({ markerScale: dn }) : undefined, inc: up !== undefined ? () => set({ markerScale: up }) : undefined };
}
