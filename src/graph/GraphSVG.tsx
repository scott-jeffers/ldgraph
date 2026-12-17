import { fontCss, fontInfo } from './fonts';
import { viewTable } from '../model/convert';
import { describeGraph } from './describe';
import { legendAt, mv, setMoved, withMove } from './moved';
import { dateTicks } from '../model/dates';
import { Fragment, forwardRef, useId, useMemo } from 'react';
import { withoutExcluded } from '../model/edit';
import { scaleBand, scaleLinear, scaleLog } from 'd3-scale';
import { kaplanMeier } from '../stats/survival';
import type { DataTable, Graph, GraphOptions } from '../model/types';
import { cellStats, columnCellStats } from '../model/summary';
import { type Descriptives } from '../stats/descriptive';
import { pStars } from '../stats/format';
import { qt } from '../stats/distributions';
import type { AnalysisOutput, Curve } from '../analysis/run';
import { colorFor, shapePath, SHAPES, type Shape } from './palette';
import { pEq } from '../analysis/output';
import { histogramGraph } from './histogram';
import { forestGraph } from './forest';
import { bubbleGraph, hbarGraph, heatmapGraph, volcanoGraph } from './moreGraphsDraw';
import { cellPlotGraph, contourGraph, parallelGraph, scatter3dGraph, splomGraph, ternaryGraph } from './multiGraphsDraw';
import { MapGraph } from './mapDraw';
import { kde } from '../stats/kde';
import { formatTick, type NumFormat } from './numberFormat';
import { BREAK_GAP, breakScale, isBroken } from './axisBreak';
import type { DataSet, LineDash, SeriesStyle, TextLook, TextPart, AxisLook, PointLook } from '../model/types';
import { plainText, rich } from './richText';

/** Graph geometry is laid out in CSS px at 96 dpi so mm sizes are exact on export. */
export const PX_PER_MM = 96 / 25.4;

/**
 * The drawing box of a graph. Text keeps its point size as a graph is resized, until the graph
 * gets too small for it (about 16 by 15 text heights): then the graph is drawn on a larger box
 * and scaled down to fit, so labels shrink together instead of running into the plot.
 */
export function graphBox(o: Pick<GraphOptions, 'widthMm' | 'heightMm' | 'fontPt' | 'titlePt' | 'title'>): { W: number; H: number; scale: number } {
  const w = o.widthMm * PX_PER_MM;
  const h = o.heightMm * PX_PER_MM;
  const fontPx = (o.fontPt ?? 8) * (96 / 72);
  // The title must fit across too (it is centred over the plot, so allow a little margin).
  const titleW = o.title ? textWidth(plainText(o.title), o.titlePt ?? ((o.fontPt ?? 8) + 1) * 1.1) * 1.06 + 8 : 0;
  const scale = Math.max(1, (fontPx * 16) / w, (fontPx * 15) / h, titleW / w);
  return { W: w * scale, H: h * scale, scale };
}
/** Average glyph width of the graph's typeface, in em (graph/fonts.ts). */
let FONT_EM = 0.55;
const AXIS = 1.1; // ~0.8 pt
// Axis looks, set per graph in applyStyle.
let AXIS_W = AXIS;
let AXIS_C = '#000';
let AXIS_LOOK: AxisLook = {};
const HEX = /^#[0-9a-f]{6}$/i;
/** Stroke for axis lines, ticks and frames (scale: a fraction of the axis width, e.g. 0.8 for minor ticks). */
export function axisStroke(scale = 1): { stroke: string; strokeWidth: number } {
  return { stroke: AXIS_C, strokeWidth: AXIS_W * scale };
}
/** Where a tick runs, measured outward from the axis: [start, end] in px (minor ticks pass a shorter length). */
export function tickSpan(len = TICK): [number, number] {
  switch (AXIS_LOOK.ticks) {
    case 'in': return [-len, 0];
    case 'cross': return [-len, len];
    case 'none': return [0, 0];
    default: return [0, len];
  }
}
/** Gridlines at each Y (and, where asked, X) tick, and the plot background and frame. */
export function axisGrid(): { y: boolean; x: boolean } {
  return { y: !!AXIS_LOOK.grid, x: !!AXIS_LOOK.xGrid };
}
const GRID_STROKE = { stroke: '#d6d6d6', strokeWidth: 0.7 };
/** The plot area's fill, Y gridlines and frame, drawn behind the data. */
function PlotBack({ left, top, right, bottom, ys }: { left: number; top: number; right: number; bottom: number; ys: number[] }) {
  const bg = AXIS_LOOK.background && HEX.test(AXIS_LOOK.background) ? AXIS_LOOK.background : null;
  return (
    <>
      {bg && <rect x={left} y={top} width={Math.max(1, right - left)} height={Math.max(1, bottom - top)} fill={bg} data-el="plot-back" />}
      {AXIS_LOOK.grid && ys.filter((v) => v > top + 0.5 && v < bottom - 0.5).map((v) => <line key={`g${v}`} x1={left} x2={right} y1={v} y2={v} {...GRID_STROKE} data-grid="y" />)}
      {AXIS_LOOK.frame && <rect x={left} y={top} width={Math.max(1, right - left)} height={Math.max(1, bottom - top)} fill="none" {...axisStroke()} data-frame="" />}
    </>
  );
}
/** Vertical gridlines at X ticks, for drawers with a number X axis. */
export function XGrid({ xs, top, bottom }: { xs: number[]; top: number; bottom: number }) {
  if (!AXIS_LOOK.xGrid) return null;
  return <>{xs.map((v) => <line key={`gx${v}`} x1={v} x2={v} y1={top} y2={bottom} {...GRID_STROKE} data-grid="x" />)}</>;
}
const TICK = 4;
// Text and marker sizes are set from each graph's options just before it is laid out.
let LABEL_PT = 9;
/** Graph title size in points: its own when set, else a little larger than the axis titles. */
let TITLE_PT = 9.9;
let TICK_PT = 8;
let TEXT_LOOK: Partial<Record<TextPart, TextLook>> = {};
/** Weight, slant and color for a kind of text, from the graph's text looks. Titles are bold unless turned off. */
function look(part: TextPart): { fontWeight?: number; fontStyle?: string; fill?: string } {
  const l = TEXT_LOOK[part] ?? {};
  const boldByDefault = part === 'title' || part === 'xTitle' || part === 'yTitle';
  const bold = l.bold ?? boldByDefault;
  return {
    fontWeight: bold ? 700 : boldByDefault ? 400 : undefined,
    ...(l.italic ? { fontStyle: 'italic' } : {}),
    ...(l.color && /^#[0-9a-f]{6}$/i.test(l.color) ? { fill: l.color } : {}),
  };
}
let MARK = 1;
let Y_RANGE: { min?: number; max?: number } = {};
/** Y ticks typed by the person, their labels (any text) and minor ticks between them. */
let Y_TICKS: number[] | null = null;
let Y_LABELS: string[] | null = null;
let Y_MINOR = 0;
let Y_LOG = false;
let Y_STEP = 0;
let LEGEND_TOP = false;
/** Legend text size (points), columns beside the plot, and a box round it. */
let LEG_PT = 8;
let LEG_COLS = 1;
let LEG_FRAME = false;
/** A legend beside the plot in one or more columns: each item's spot, and the whole width and height. */
function sideLegend(titles: string[], extra: number) {
  const rowH = LEG_PT * PT + 6;
  const colW = Math.max(0, ...titles.map((t) => textWidth(t, LEG_PT))) + extra;
  const cols = Math.max(1, Math.min(LEG_COLS, titles.length));
  const per = Math.max(1, Math.ceil(titles.length / cols));
  return { width: cols * colW, height: per * rowH, at: (k: number) => `translate(${Math.floor(k / per) * colW},${(k % per) * rowH})` };
}
/** The box round a legend, when asked for. */
function LegendFrame({ w, h }: { w: number; h: number }) {
  if (!LEG_FRAME) return null;
  return <rect x={-4} y={-(LEG_PT * PT) / 2 - 3} width={Math.max(1, w)} height={Math.max(1, h)} fill="#fff" stroke="#000" strokeWidth={0.7} data-legend-frame="" />;
}
let NUM_FMT: NumFormat = 'auto';
let Y_BREAK: Graph['options']['yBreak'] = null;
let GRAPH_ID = '';

/** Hatched, cross-hatched or dotted fills for bars, so they still tell apart in black and white. */
function PatternDefs({ palette }: { palette: Graph['options']['palette'] }) {
  const used = SERIES.map((st, i) => (st?.pattern ? { i, kind: st.pattern } : null)).filter((p): p is { i: number; kind: NonNullable<SeriesStyle['pattern']> } => !!p);
  if (!used.length) return null;
  return (
    <defs>
      {used.map(({ i, kind }) => {
        const c = colorOf(palette, i);
        return (
          <pattern key={i} id={`pat-${GRAPH_ID}-${i}`} patternUnits="userSpaceOnUse" width={5} height={5} patternTransform={kind === 'dots' ? undefined : 'rotate(45)'}>
            <rect width={5} height={5} fill="#fff" />
            <rect width={5} height={5} fill={c} fillOpacity={0.12} />
            {kind === 'dots' ? (
              <circle cx={2.5} cy={2.5} r={0.95} fill={c} />
            ) : (
              <>
                <line x1={0} y1={0} x2={0} y2={5} stroke={c} strokeWidth={1.3} />
                {kind === 'crosshatch' && <line x1={0} y1={0} x2={5} y2={0} stroke={c} strokeWidth={1.3} />}
              </>
            )}
          </pattern>
        );
      })}
    </defs>
  );
}

/** Text the person placed on the graph, each with an optional arrow. */
function notesLayer(o: Graph['options'], W: number, H: number) {
  if (!o.notes?.length) return null;
  const fs = (TICK_PT + 1) * PT;
  return (
    <g data-el="notes">
      {o.notes.map((n) => {
        const tx = n.x * W;
        const ty = n.y * H;
        let arrow = null;
        if (n.arrow) {
          const ax = n.arrow.x * W;
          const ay = n.arrow.y * H;
          // Start the shaft at the edge of the text's box nearest the target.
          const w = textWidth(n.text, TICK_PT + 1);
          const sx = Math.max(tx, Math.min(tx + w, ax));
          const sy = ay < ty - fs / 2 ? ty - fs * 0.6 : ay > ty + fs / 2 ? ty + fs * 0.45 : ty;
          const ang = Math.atan2(ay - sy, ax - sx);
          const hl = 5.5;
          const head = [ang - 0.42, ang + 0.42].map((a) => `${(ax - hl * Math.cos(a)).toFixed(2)},${(ay - hl * Math.sin(a)).toFixed(2)}`);
          arrow = (
            <g data-el="note-arrow" data-id={n.id}>
              <line x1={sx} y1={sy} x2={ax - 3 * Math.cos(ang)} y2={ay - 3 * Math.sin(ang)} stroke="#000" strokeWidth={0.9} />
              <path d={`M${ax.toFixed(2)},${ay.toFixed(2)}L${head[0]}L${head[1]}Z`} fill="#000" />
              <circle data-screen-only data-grip="" cx={ax} cy={ay} r={7} fill="transparent" />
            </g>
          );
        }
        return (
          <g key={n.id}>
            {arrow}
            <text data-el="note" data-id={n.id} tabIndex={-1} x={tx} y={ty} dy="0.32em" fontSize={fs} fontWeight={n.bold ? 700 : 400}>
              {rich(n.text, fs)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** A bar's fill: the data set's pattern if it has one, else its color washed to `opacity`. */
function barFill(i: number, color: string, opacity: number) {
  const pat = SERIES[i]?.pattern;
  return pat ? { fill: `url(#pat-${GRAPH_ID}-${i})`, fillOpacity: 1 } : { fill: color, fillOpacity: fillOf(i) ?? opacity };
}
/** A data set's own fill opacity (0 to 1), if set. */
function fillOf(i: number): number | undefined {
  const f = SERIES[i]?.fillOpacity;
  return f != null && Number.isFinite(f) ? Math.max(0, Math.min(1, f)) : undefined;
}
/** Looks given to single points, by data set index: the value (and X, or row) they belong to. */
let PT_LOOKS: { i: number; v: number; x?: number; row: number; mean: boolean; look: PointLook }[] = [];
/** Build PT_LOOKS from the graph's point looks, keyed like hidden points ("set:row:replicate", or "set:row" for a mean). */
function setPointLooks(o: GraphOptions, t: DataTable) {
  PT_LOOKS = [];
  for (const [key, look] of Object.entries(o.pointLook ?? {})) {
    const [id, rs, ks] = key.split(':');
    const i = t.datasets.findIndex((d) => d.id === id);
    const row = Number(rs);
    if (i < 0 || !Number.isInteger(row)) continue;
    const d = t.datasets[i];
    if (ks === undefined) {
      const vals = (d.values[row] ?? []).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (!vals.length) continue;
      PT_LOOKS.push({ i, v: vals.reduce((a, b) => a + b, 0) / vals.length, x: t.x[row] ?? undefined, row, mean: true, look });
    } else {
      const v = d.values[row]?.[Number(ks)];
      if (typeof v === 'number' && Number.isFinite(v)) PT_LOOKS.push({ i, v, x: t.kind === 'xy' ? (t.x[row] ?? undefined) : undefined, row, mean: false, look });
    }
  }
}
/** A single point's own color, shape and label, if it has any. `row` narrows grouped graphs to their row. */
function ptLook(i: number, v: number, x?: number, mean = false, row?: number): { color?: string; shape?: Shape; label?: string } | undefined {
  if (!PT_LOOKS.length) return undefined;
  const hit = PT_LOOKS.find((p) => p.i === i && (row === undefined || p.row === row) && (p.x === undefined || x === undefined || p.x === x) && (mean ? p.mean || Math.abs(p.v - v) < 1e-9 * Math.max(1, Math.abs(v)) : !p.mean && p.v === v));
  if (!hit) return undefined;
  const l = hit.look;
  return { color: l.color && HEX.test(l.color) ? l.color : undefined, shape: l.shape && SHAPES.includes(l.shape) ? l.shape : undefined, label: l.label?.trim() ? l.label.trim().slice(0, 80) : undefined };
}
/** A point's own label, beside it on the right. */
function PtLabel({ x, y, r, text }: { x: number; y: number; r: number; text: string }) {
  return (
    <text x={x + r + 2.5} y={y} dy="0.32em" fontSize={TICK_PT * PT * 0.95} data-el="point-label" pointerEvents="none">
      {text}
    </text>
  );
}
/** A data set's marker radius: the drawing's, times its own marker size. */
function markR(i: number, r: number): number {
  const k = SERIES[i]?.markerScale;
  return k != null && Number.isFinite(k) ? r * Math.max(0.5, Math.min(2.5, k)) : r;
}
/** Per-data-set style by data set index, from the graph's series overrides. */
let SERIES: (SeriesStyle | undefined)[] = [];
/** The graph's line and error bar settings (points), for data sets without their own. */
let LINE_PT: number | undefined;
let LINE_DASH: LineDash | undefined;
let ERR_PT: number | undefined;
let CAP_PT: number | undefined;

/** Dash patterns, in multiples of the line width so thick dashed lines keep their rhythm. */
const DASH_UNITS: Record<LineDash, number[] | null> = { solid: null, dash: [4, 2.5], dot: [0.1, 2.2], dashdot: [4, 2, 0.1, 2], long: [8, 3] };
export function dashArray(d: LineDash | undefined, widthPx: number): string | undefined {
  const u = d && DASH_UNITS[d];
  return u ? u.map((k) => +(k * Math.max(widthPx, 1)).toFixed(2)).join(' ') : undefined;
}
/** A data set's connecting-line width in px (base: the drawing's own default). */
function lineWOf(i: number, base = 1.5): number {
  const pt = SERIES[i]?.lineWidth ?? LINE_PT;
  return pt != null ? pt * PT : base;
}
function dashOf(i: number): LineDash | undefined {
  return SERIES[i]?.dash ?? LINE_DASH;
}
/** Props for a data set's line: width, dash and round dots. */
/** A fitted curve's stroke: its own thickness and pattern where set, else the data set's line. */
function fitProps(i: number) {
  const st = SERIES[i];
  if (st?.fitWidth == null && !st?.fitDash) return lineProps(i);
  const w = st?.fitWidth != null ? Math.max(0.25, Math.min(6, st.fitWidth)) * PT : lineWOf(i, 1.5);
  const dash = st?.fitDash ?? dashOf(i);
  return { strokeWidth: w, strokeDasharray: dashArray(dash, w), strokeLinecap: dash === 'dot' || dash === 'dashdot' ? ('round' as const) : undefined };
}
function lineProps(i: number, base = 1.5, dash = dashOf(i)) {
  const w = lineWOf(i, base);
  return { strokeWidth: w, strokeDasharray: dashArray(dash, w), strokeLinecap: dash === 'dot' || dash === 'dashdot' ? ('round' as const) : undefined };
}
/** A data set's error bar width in px. */
function errWOf(i: number, base = AXIS): number {
  const pt = SERIES[i]?.errorWidth ?? ERR_PT;
  return pt != null ? pt * PT : base;
}
/** A data set's error bar cap width in px (base: the drawing's own). */
function capOf(i: number, base: number): number {
  const pt = SERIES[i]?.capWidth ?? CAP_PT;
  return pt != null ? pt * PT : base;
}

function applyStyle(o: Graph['options'], datasets: DataSet[], graphId = '') {
  GRAPH_ID = graphId;
  TICK_PT = o.fontPt ?? 8;
  LABEL_PT = o.labelPt ?? TICK_PT + 1;
  TEXT_LOOK = o.textLook ?? {};
  AXIS_LOOK = o.axisLook ?? {};
  AXIS_W = AXIS_LOOK.width && AXIS_LOOK.width > 0 ? Math.min(6, AXIS_LOOK.width) * PT : AXIS;
  AXIS_C = AXIS_LOOK.color && HEX.test(AXIS_LOOK.color) ? AXIS_LOOK.color : '#000';
  TITLE_PT = o.titlePt ?? LABEL_PT * 1.1;
  FONT_EM = fontInfo(o.fontFamily).em;
  MARK = o.markerScale ?? 1;
  Y_RANGE = { min: o.yMin ?? undefined, max: o.yMax ?? undefined };
  Y_LOG = !!o.yLog;
  Y_STEP = o.yStep && o.yStep > 0 ? o.yStep : 0;
  Y_TICKS = cleanTicks(o.yTicks);
  Y_LABELS = Y_TICKS && o.yTickLabels?.length ? o.yTickLabels : null;
  Y_MINOR = Math.max(0, Math.min(9, Math.round(o.yMinor ?? 0)));
  LEGEND_TOP = o.legendPos === 'top';
  LEG_PT = o.legendLook?.pt && o.legendLook.pt >= 4 && o.legendLook.pt <= 36 ? o.legendLook.pt : TICK_PT;
  LEG_COLS = Math.max(1, Math.min(4, Math.round(o.legendLook?.columns ?? 1)));
  LEG_FRAME = !!o.legendLook?.frame;
  NUM_FMT = o.numFormat ?? 'auto';
  Y_BREAK = o.yBreak ?? null;
  SERIES = datasets.map((d) => o.series?.[d.id]);
  LINE_PT = o.lineWidth;
  LINE_DASH = o.lineDash;
  ERR_PT = o.errorWidth;
  CAP_PT = o.capWidth;
  const box = graphBox(o);
  setMoved(o, box.W, box.H);
}

/**
 * Data sets a step splits out of one of the table's data sets (ids "source~part", e.g. one
 * column per X value) take that data set's color and shape, so a box plot per X reads by
 * data set rather than as a rainbow. Their own settings, if any, still win.
 */
function withInherited(o: Graph['options'], source: DataTable, shown: DataTable): Graph['options'] {
  if (shown === source || !o.view) return o;
  let series: Record<string, SeriesStyle> | undefined;
  for (const d of shown.datasets) {
    const cut = d.id.indexOf('~');
    if (cut < 0) continue;
    const k = source.datasets.findIndex((x) => x.id === d.id.slice(0, cut));
    if (k < 0) continue;
    series ??= { ...o.series };
    series[d.id] = { color: colorFor(o.palette, k), shape: SHAPES[k % SHAPES.length], ...o.series?.[source.datasets[k].id], hidden: false, ...o.series?.[d.id] };
  }
  return series ? { ...o, series } : o;
}

/** Counts can't be fractional: use whole-number Y ticks unless the person set a step. */
function wholeYTicks(y: ReturnType<typeof scaleLinear<number, number>>) {
  if (Y_STEP || isLogScale(y)) return;
  const t = y.ticks(6);
  if (t.length > 1 && t[1] - t[0] < 1) Y_STEP = 1;
}

/** A data set's color: its own if set, else the palette's. */
function colorOf(palette: Graph['options']['palette'], i: number) {
  return SERIES[i]?.color ?? colorFor(palette, i);
}

function shapeOf(i: number): Shape {
  return SERIES[i]?.shape ?? SHAPES[i % SHAPES.length];
}

/** Marker fill: white for open markers. */
function markFill(i: number, color: string) {
  return SERIES[i]?.open ? '#fff' : color;
}

/** Data sets hidden on this graph draw nothing; they keep their index, so colors don't shift. */
/**
 * Values hidden on this graph only ("dataSetId:row" for a whole row of a data set, or
 * "dataSetId:row:replicate" for one value). They stay in the table and in every analysis.
 */
export function withoutHiddenPoints(t: DataTable, keys: string[] | undefined): DataTable {
  if (!keys?.length) return t;
  const set = new Set(keys);
  return {
    ...t,
    datasets: t.datasets.map((d) => {
      if (!keys.some((k) => k.startsWith(d.id + ':'))) return d;
      return { ...d, values: d.values.map((row, r) => (set.has(`${d.id}:${r}`) ? row.map(() => null) : row.map((v, k) => (set.has(`${d.id}:${r}:${k}`) ? null : v)))) };
    }),
  };
}

/** Excluded values to draw faded on the graph: data set index, row, replicate, X and value. */
export interface Ghost {
  i: number;
  r: number;
  k: number;
  x: number | null;
  v: number;
}
export function excludedGhosts(t: DataTable, o: Graph['options']): Ghost[] {
  if (o.showExcluded === false || o.view || (t.yFormat && t.yFormat !== 'replicates')) return [];
  if (t.kind !== 'xy' && t.kind !== 'column') return [];
  const hidden = new Set(o.hiddenPoints ?? []);
  const out: Ghost[] = [];
  t.datasets.forEach((d, i) => {
    if (o.series?.[d.id]?.hidden || !d.excluded) return;
    d.excluded.forEach((row, r) =>
      row?.forEach((ex, k) => {
        const v = d.values[r]?.[k];
        if (!ex || v === null || v === undefined || hidden.has(`${d.id}:${r}`) || hidden.has(`${d.id}:${r}:${k}`)) return;
        if (t.kind === 'xy' && (t.x[r] === null || t.x[r] === undefined)) return;
        out.push({ i, r, k, x: t.kind === 'xy' ? (t.x[r] as number) : null, v });
      }),
    );
  });
  return out;
}
let GHOSTS: Ghost[] = [];

/** An excluded value: an open, faded marker in a dashed ring, so it stays visible but reads as left out. */
function ghostMark(g: Ghost, cx: number, cy: number, r: number, color: string, title: string) {
  return (
    <g key={`ghost${g.i}-${g.r}-${g.k}`} data-el="excluded" data-i={g.i} data-r={g.r} data-k={g.k} opacity={0.55}>
      <path d={shapePath(shapeOf(g.i), r)} transform={`translate(${cx.toFixed(2)},${cy.toFixed(2)})`} fill="#fff" stroke={color} strokeWidth={1} />
      <circle cx={cx} cy={cy} r={r + 3} fill="none" stroke={color} strokeWidth={0.8} strokeDasharray="2 1.6" />
      <title>{title}</title>
    </g>
  );
}

function hideSets(t: DataTable, o: Graph['options']): DataTable {
  if (!o.series || !t.datasets.some((d) => o.series?.[d.id]?.hidden)) return t;
  return { ...t, datasets: t.datasets.map((d) => (o.series?.[d.id]?.hidden ? { ...d, values: d.values.map((r) => r.map(() => null)) } : d)) };
}

/**
 * A legend laid out in rows above the plot, wrapping at `width`. Returns each
 * item's offset and the band height to reserve.
 */
function legendRows(titles: string[], width: number, swatch: number) {
  const rowH = LEG_PT * PT + 6;
  let x = 0;
  let y = 0;
  const pos = titles.map((t) => {
    const w = swatch + 5 + textWidth(t, LEG_PT) + 12;
    if (x > 0 && x + w > width) {
      x = 0;
      y += rowH;
    }
    const p = { x, y };
    x += w;
    return p;
  });
  // Leave room under the last row for the top Y tick label, which sits half above the plot.
  return { pos, rowsH: titles.length ? y + rowH : 0, width: titles.length ? Math.max(...pos.map((p, k) => p.x + swatch + 5 + textWidth(titles[k], LEG_PT) + 4)) : 0, height: titles.length ? y + rowH + (TICK_PT * PT) / 2 + 4 : 0 };
}
const PT = 96 / 72;

/**
 * Height kept above the plot for the graph title: its baseline and descenders, then room
 * for the top Y tick label (centred on the plot's top edge, so half of it rises above),
 * and a clear gap so the title never crowds that label.
 */
export function titleBand(): number {
  return TITLE_PT * PT * 1.25 + (TICK_PT * PT) / 2 + 5;
}

interface Props {
  table: DataTable;
  graph: Graph;
  comparisons?: AnalysisOutput | null;
  fit?: AnalysisOutput | null;
}

/** A data set's own error bar kind, if it has one, else the graph's. */
function errKind(kind: Graph['options']['errorBar'], i?: number): Graph['options']['errorBar'] {
  return (i !== undefined && SERIES[i]?.errorBar) || kind;
}
/** Whether a data set draws error bars at all (its own kind, else the graph's). */
function hasErrBars(kind: Graph['options']['errorBar'], i: number): boolean {
  return errKind(kind, i) !== 'none';
}
/** Length of the upper error bar. `i` (a data set index) applies its own kind and direction. */
function errorHalf(d: Descriptives & { up?: number }, kind: Graph['options']['errorBar'], i?: number): number {
  kind = errKind(kind, i);
  if (i !== undefined && SERIES[i]?.errorDir === 'down') return 0;
  if (kind === 'none') return 0;
  // Summary data entered without n: draw the error values as entered.
  if (d.up !== undefined) return d.up;
  if (kind === 'sd') return d.sd;
  if (kind === 'sem') return d.sem;
  if (kind === 'ci95') return d.n > 1 ? qt(0.975, d.n - 1) * d.sem : NaN;
  return 0;
}

/** Length of the lower error bar; differs from the upper one only for +/− and limit entry formats. */
function errorLow(d: Descriptives & { up?: number; down?: number }, kind: Graph['options']['errorBar'], i?: number): number {
  kind = errKind(kind, i);
  if (i !== undefined && SERIES[i]?.errorDir === 'up') return 0;
  if (kind === 'none') return 0;
  if (d.down !== undefined) return d.down;
  return errorHalf(d, kind);
}

function textWidth(s: string, pt: number) {
  // Arial averages ~0.55em per glyph (other fonts a little more or less); good enough for layout decisions.
  return s.length * pt * PT * FONT_EM;
}

/** Spread points sideways so equal values don't hide each other (a simple beeswarm). */
function beeswarm(values: number[], y: (v: number) => number, r: number, maxHalf: number): { v: number; dx: number }[] {
  const sorted = [...values].sort((a, b) => a - b);
  const placed: { v: number; dx: number; py: number }[] = [];
  const step = r * 2.1;
  for (const v of sorted) {
    const py = y(v);
    let dx = 0;
    for (let k = 0; k < 40; k++) {
      const cand = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step * 0.55;
      const clash = placed.some((p) => Math.abs(p.py - py) < step && Math.abs(p.dx - cand) < step);
      if (!clash) {
        dx = cand;
        break;
      }
      dx = cand;
    }
    placed.push({ v, dx: Math.max(-maxHalf, Math.min(maxHalf, dx)), py });
  }
  return placed;
}

export const GraphSVG = forwardRef<SVGSVGElement, Props>(function GraphSVG({ table: entered, graph, comparisons, fit }, ref) {
  // Excluded values don't count toward what is drawn; they show as faded ghosts instead (excludedGhosts).
  // Values hidden on this graph are left off it.
  const o = graph.options;
  const table = useMemo(() => hideSets(viewTable(withoutHiddenPoints(withoutExcluded(entered), o.hiddenPoints), o.view), o), [entered, o]);
  const { W, H } = graphBox(o);
  // Read by screen readers, and kept as the description inside exported SVG files.
  const description = useMemo(() => describeGraph(table, graph), [table, graph]);
  const descId = `desc-${useId().replace(/:/g, '')}`;

  const content = useMemo(() => {
    applyStyle(withInherited(graph.options, entered, table), table.datasets, graph.id);
    setPointLooks(graph.options, entered);
    GHOSTS = excludedGhosts(entered, graph.options);
    return (
      <>
        {PatternDefs({ palette: graph.options.palette })}
        {draw()}
        {notesLayer(graph.options, W, H)}
      </>
    );
  }, [table, graph, W, H, comparisons, fit]);

  function draw() {
    switch (table.kind) {
      case 'xy':
        return xyGraph(table, graph, W, H, fit ?? null);
      case 'grouped':
        if (graph.options.style === 'heatmap') return heatmapGraph(table, graph, W, H);
        return groupedGraph(table, graph, W, H);
      case 'contingency':
        if (graph.options.style === 'forest') return forestGraph(table, graph, W, H);
        return groupedGraph(table, graph, W, H);
      case 'survival':
        if (graph.options.style === 'forest') return forestGraph(table, graph, W, H);
        return survivalGraph(table, graph, W, H);
      case 'parts':
        return partsGraph(table, graph, W, H);
      default:
        if (graph.options.style === 'forest') return forestGraph(table, graph, W, H);
        if (graph.options.style === 'hbar') return hbarGraph(table, graph, W, H);
        if (graph.options.style === 'bubble' && table.kind === 'multi') return bubbleGraph(table, graph, W, H);
        if (graph.options.style === 'volcano' && table.kind === 'multi') return volcanoGraph(table, graph, W, H);
        if (table.kind === 'multi')
          switch (graph.options.style) {
            case 'splom':
              return splomGraph(table, graph, W, H);
            case 'parallel':
              return parallelGraph(table, graph, W, H);
            case 'cellplot':
              return cellPlotGraph(table, graph, W, H);
            case 'ternary':
              return ternaryGraph(table, graph, W, H);
            case 'scatter3d':
              return scatter3dGraph(table, graph, W, H);
            case 'contour':
              return contourGraph(table, graph, W, H);
            case 'map':
              return <MapGraph table={table} graph={graph} W={W} H={H} />;
          }
        return graph.options.style === 'histogram' ? histogramGraph(table, graph, W, H) : columnGraph(table, graph, W, H, comparisons ?? null);
    }
  }

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={`${o.widthMm}mm`}
      height={`${o.heightMm}mm`}
      viewBox={`0 0 ${W.toFixed(2)} ${H.toFixed(2)}`}
      fontFamily={fontCss(o.fontFamily)}
      style={{ overflow: 'visible', background: '#fff' }}
      role="img"
      aria-label={plainText(o.title) || graph.name}
      aria-describedby={descId}
    >
      <desc id={descId}>{description}</desc>
      <rect x={0} y={0} width={W} height={H} fill="#fff" />
      {content}
    </svg>
  );
});

/**
 * dataLo is the lowest value actually drawn (means and points, not error bars). When the
 * axis starts at zero and no data are negative, error bars that dip below zero are cut at
 * the axis instead of pulling the axis negative.
 */
function niceY(lo: number, hi: number, fromZero: boolean, extraTop = 0, dataLo = lo): ReturnType<typeof scaleLinear<number, number>> {
  // Log axis: whole decades around the data; only when everything drawn is above zero.
  if (Y_LOG && lo > 0 && Number.isFinite(hi)) {
    const { min, max } = Y_RANGE;
    const a = min !== undefined && min > 0 ? min : 10 ** Math.floor(Math.log10(lo));
    const b = max !== undefined && max > a ? max : 10 ** Math.ceil(Math.log10(hi === lo ? hi * 10 : hi));
    return scaleLog().domain([a, b]).clamp(true) as unknown as ReturnType<typeof scaleLinear<number, number>>;
  }
  if (fromZero && dataLo >= 0 && lo < 0) return niceY(0, hi, fromZero, extraTop).clamp(true);
  const { min, max } = Y_RANGE;
  // Typed ticks: the axis runs from the first to the last, or further if the data does.
  if (Y_TICKS && !(min !== undefined && max !== undefined)) {
    const lo2 = Number.isFinite(lo) ? (fromZero ? Math.min(0, lo) : lo) : Y_TICKS[0];
    const hi2 = Number.isFinite(hi) ? hi + (hi - lo2) * extraTop : Y_TICKS[Y_TICKS.length - 1];
    const a = min ?? Math.min(lo2, Y_TICKS[0]);
    const b = max ?? Math.max(hi2, Y_TICKS[Y_TICKS.length - 1]);
    if (b > a) return scaleLinear().domain([a, b]);
  }
  // A range typed by the person wins; a half-set range keeps the automatic other end.
  if (min !== undefined && max !== undefined && max > min) return scaleLinear().domain([min, max]);
  if (min !== undefined || max !== undefined) {
    const auto = niceAuto(lo, hi, fromZero, extraTop).domain();
    const a = min ?? auto[0];
    const b = max ?? auto[1];
    if (b > a) return scaleLinear().domain([a, b]);
  }
  return niceAuto(lo, hi, fromZero, extraTop);
}

function niceAuto(lo: number, hi: number, fromZero: boolean, extraTop: number) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    lo = 0;
    hi = 1;
  }
  if (fromZero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (lo === hi) hi = lo + 1;
  const span = hi - lo;
  return scaleLinear().domain([lo, hi + span * extraTop]).nice(6);
}

function fmtTick(v: number, step: number) {
  return formatTick(v, step, NUM_FMT);
}

function isLogScale(y: ReturnType<typeof scaleLinear<number, number>>) {
  return 'base' in y;
}

/** Y ticks: decades on a log axis, the person's step if set, else about six nice ticks. */
function yTicks(y: ReturnType<typeof scaleLinear<number, number>>, thin = true): number[] {
  const [a, b] = y.domain();
  if (Y_TICKS) return inDomain(Y_TICKS, [a, b]).filter((t) => !isBroken(y) || t <= y.gap[0] || t >= y.gap[1]);
  if (isLogScale(y)) return decades([a, b], Infinity);
  if (isBroken(y)) {
    const [g0, g1] = y.gap;
    // Labels either side of the break would touch; keep a line of text between kept ticks.
    const kept: number[] = [];
    for (const t of (stepTicks([a, b], Y_STEP) ?? y.ticks(6)).filter((t) => t <= g0 || t >= g1))
      if (!kept.length || Math.abs(y(t) - y(kept[kept.length - 1])) >= TICK_PT * PT * 1.15) kept.push(t);
    return kept;
  }
  return stepTicks([a, b], Y_STEP) ?? fewerTicks(y, (ts) => !thin || ts.every((t, i) => i === 0 || Math.abs(y(t) - y(ts[i - 1])) >= TICK_PT * PT * 1.2));
}

/**
 * About six nice ticks, or fewer when their labels would run into each other on a small
 * graph or at a large text size. Fewer ticks are still nice numbers (d3's 1-2-5 steps).
 */
function fewerTicks(sc: { ticks: (n: number) => number[] }, fits: (ticks: number[]) => boolean): number[] {
  for (let n = 6; n >= 2; n--) {
    const ts = sc.ticks(n);
    if (fits(ts)) return ts;
  }
  // Even two steps crowd: keep the ends, or just the first.
  const ts = sc.ticks(2);
  const ends = ts.length > 1 ? [ts[0], ts[ts.length - 1]] : ts;
  return fits(ends) ? ends : ts.slice(0, 1);
}

/** X tick labels sit side by side: each pair needs its half-widths plus a small gap between centers. */
function xLabelsFit(x: (v: number) => number, ts: number[]): boolean {
  const step = ts.length > 1 ? ts[1] - ts[0] : 1;
  const w = ts.map((t) => textWidth(fmtTick(t, step), TICK_PT));
  return ts.every((t, i) => i === 0 || Math.abs(x(t) - x(ts[i - 1])) >= (w[i] + w[i - 1]) / 2 + TICK_PT * PT * 0.6);
}

/** The person's own label for a typed tick, if they gave one. */
function ownLabel(ticks: number[] | null, labels: string[] | null | undefined, t: number): string | undefined {
  if (!ticks || !labels) return undefined;
  const k = ticks.findIndex((v) => Math.abs(v - t) <= 1e-9 * Math.max(1, Math.abs(t)));
  return k >= 0 && labels[k] !== undefined && labels[k].trim() !== '' ? labels[k].trim() : undefined;
}

function yTickText(y: ReturnType<typeof scaleLinear<number, number>>, t: number, step: number) {
  const own = ownLabel(Y_TICKS, Y_LABELS, t);
  if (own !== undefined) return own;
  if (!isLogScale(y)) return fmtTick(t, step);
  const e = Math.round(Math.log10(t));
  return e >= 0 && e <= 2 ? String(10 ** e) : `10${e}`;
}

function YAxis({ y, left, top, bottom, title, right }: { y: ReturnType<typeof scaleLinear<number, number>>; left: number; top: number; bottom: number; title: string; right?: number }) {
  const ticks = yTicks(y);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const mid = (top + bottom) / 2;
  const widest = Math.max(...ticks.map((t) => textWidth(yTickText(y, t, step), TICK_PT)));
  const log = isLogScale(y);
  return (
    <>
    {right !== undefined && <PlotBack left={left} top={top} right={right} bottom={bottom} ys={ticks.map((t) => y(t))} />}
    {right !== undefined && <PlotMark left={left} top={top} right={right} bottom={bottom} />}
    <g data-el="axis-y" tabIndex={-1} {...look('ticks')}>
      {/* A wider invisible target so the thin axis is easy to right-click. */}
      <rect data-screen-only x={left - widest - TICK - (title ? 8 + LABEL_PT * PT : 0) - 6} y={top} width={widest + TICK + (title ? 8 + LABEL_PT * PT : 0) + 10} height={Math.max(1, bottom - top)} fill="transparent" />
      {isBroken(y) ? (
        <>
          <line x1={left} x2={left} y1={y.gapPx[0]} y2={bottom} {...axisStroke()} strokeLinecap="square" />
          <line x1={left} x2={left} y1={top} y2={y.gapPx[1]} {...axisStroke()} strokeLinecap="square" />
          <path d={`M${left - 4},${y.gapPx[0] + 2}l8,-4M${left - 4},${y.gapPx[1] + 2}l8,-4`} {...axisStroke()} />
        </>
      ) : (
        <line x1={left} x2={left} y1={top} y2={bottom} {...axisStroke()} strokeLinecap="square" />
      )}
      {(log && !Y_MINOR ? minorLogTicks(y.domain()) : minorTicks(ticks, Y_MINOR, y.domain(), log)).map((t) => (
        <line key={`m${t}`} x1={left - tickSpan(TICK * 0.55)[0]} x2={left - tickSpan(TICK * 0.55)[1]} y1={y(t)} y2={y(t)} {...axisStroke(0.8)} />
      ))}
      {ticks.map((t) => (
        <g key={t} transform={`translate(${left},${y(t)})`}>
          <line x1={-tickSpan()[0]} x2={-tickSpan()[1]} {...axisStroke()} />
          <text x={-TICK - 3} dy="0.32em" textAnchor="end" fontSize={TICK_PT * PT}>
            {ownLabel(Y_TICKS, Y_LABELS, t) ?? (log ? <PowerOfTen v={t} /> : fmtTick(t, step))}
          </text>
        </g>
      ))}
      {title && (
        <text
          transform={withMove('yTitle', `translate(${left - TICK - 8 - widest},${mid}) rotate(-90)`)}
          textAnchor="middle"
          fontSize={LABEL_PT * PT}
          {...look('yTitle')}
          data-el="y-title"
        >
          {rich(title, LABEL_PT * PT)}
        </text>
      )}
    </g>
    </>
  );
}

/** A dashed line at Y = 0 across the plot, when zero is on the axis. */
function ZeroLine({ y, left, right }: { y: ReturnType<typeof scaleLinear<number, number>>; left: number; right: number }) {
  const [a, b] = y.domain();
  if (isLogScale(y) || Math.min(a, b) > 0 || Math.max(a, b) < 0) return null;
  return <line data-el="zero-line" x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#6B6B6B" strokeWidth={AXIS * 0.9} strokeDasharray="4 3" />;
}

/**
 * The plot area (inside the axes), for choosing and resizing it on screen. Invisible and
 * never exported; clicks on empty plot space find it by position.
 */
export function PlotMark({ left, top, right, bottom }: { left: number; top: number; right: number; bottom: number }) {
  return <rect data-el="plot" data-screen-only="" x={left} y={top} width={Math.max(1, right - left)} height={Math.max(1, bottom - top)} fill="none" stroke="none" pointerEvents="none" />;
}

function yAxisWidth(y: ReturnType<typeof scaleLinear<number, number>>, title: string) {
  // Before the axis has its length, size it for the full set of ticks; thinning only drops labels.
  const ticks = yTicks(y, false);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const widest = Math.max(...ticks.map((t) => textWidth(yTickText(y, t, step), TICK_PT)));
  return TICK + 3 + widest + (title ? 8 + LABEL_PT * PT : 0) + 4;
}

/** Where the Y axis is broken, a white band across the plot cuts bars and lines, with slanted marks at its edges. */
function BreakBand({ y, left, right }: { y: ReturnType<typeof scaleLinear<number, number>>; left: number; right: number }) {
  if (!isBroken(y)) return null;
  const [a, b] = y.gapPx;
  return (
    <g data-el="axis-break">
      <rect x={left + AXIS} y={Math.min(a, b) + 1} width={Math.max(0, right - left - AXIS)} height={BREAK_GAP - 2} fill="#fff" />
    </g>
  );
}

/** A Y axis on the right of the plot, for data sets drawn against a second scale. */
function RightYAxis({ y, right, top, bottom, title }: { y: ReturnType<typeof scaleLinear<number, number>>; right: number; top: number; bottom: number; title: string }) {
  const ticks = y.ticks(6);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const widest = Math.max(...ticks.map((t) => textWidth(fmtTick(t, step), TICK_PT)));
  return (
    <g data-el="axis-y2" tabIndex={-1}>
      <rect data-screen-only x={right} y={top} width={widest + TICK + (title ? 8 + LABEL_PT * PT : 0) + 10} height={Math.max(1, bottom - top)} fill="transparent" />
      <line x1={right} x2={right} y1={top} y2={bottom} {...axisStroke()} strokeLinecap="square" />
      {ticks.map((t) => (
        <g key={t} transform={`translate(${right},${y(t)})`}>
          <line x1={tickSpan()[0]} x2={tickSpan()[1]} {...axisStroke()} />
          <text x={TICK + 3} dy="0.32em" fontSize={TICK_PT * PT}>
            {fmtTick(t, step)}
          </text>
        </g>
      ))}
      {title && (
        <text transform={withMove('y2Title', `translate(${right + TICK + 8 + widest},${(top + bottom) / 2}) rotate(90)`)} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('yTitle')} data-el="y2-title" tabIndex={-1}>
          {rich(title, LABEL_PT * PT)}
        </text>
      )}
    </g>
  );
}

function rightAxisWidth(y: ReturnType<typeof scaleLinear<number, number>>, title: string) {
  const ticks = y.ticks(6);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return TICK + 3 + Math.max(...ticks.map((t) => textWidth(fmtTick(t, step), TICK_PT))) + (title ? 8 + LABEL_PT * PT : 0) + 4;
}

// ---------------------------------------------------------------- Column graphs

function columnGraph(table: DataTable, graph: Graph, W: number, H: number, cmp: AnalysisOutput | null) {
  const o = graph.options;
  const all = table.datasets.map((ds, i) => ({ i, title: o.xLabels?.[ds.id] ?? ds.title, st: columnCellStats(table, i) }));
  const sets = all
    .filter((s) => s.st)
    .map((s) => ({ i: s.i, title: s.title, vals: s.st!.points, rows: table.datasets[s.i].values.map(firstValue) }));
  if (!sets.length) return <EmptyNote W={W} H={H} text="Enter data to draw this graph" />;

  const stats = all.filter((s) => s.st).map((s) => s.st!);
  let dataLo = Infinity;
  let lo = Infinity;
  let hi = -Infinity;
  sets.forEach((st, k) => {
    const d = stats[k];
    const e = errorHalf(d, o.errorBar, st.i) || 0;
    const eLow = errorLow(d, o.errorBar, st.i) || 0;
    const showsPoints = o.showPoints || o.style === 'box' || o.style === 'violin' || o.style === 'before-after';
    if (showsPoints || o.style === 'box') {
      lo = Math.min(lo, d.min);
      hi = Math.max(hi, d.max);
    }
    lo = Math.min(lo, d.mean - eLow);
    hi = Math.max(hi, d.mean + e);
    dataLo = Math.min(dataLo, d.mean, showsPoints ? d.min : Infinity);
  });

  // Comparisons drawn as brackets above the data.
  const hiddenPairs = new Set(o.hiddenPairs ?? []);
  const rawComparisons = (cmp?.comparisons ?? []).filter((c) => (o.showNs || c.p < 0.05) && !hiddenPairs.has(pairKey(c.a, c.b)));
  const pos = new Map(sets.map((s, k) => [s.i, k]));
  const brackets = rawComparisons
    .filter((c) => pos.has(c.a) && pos.has(c.b))
    .map((c) => ({ ...c, ka: Math.min(pos.get(c.a)!, pos.get(c.b)!), kb: Math.max(pos.get(c.a)!, pos.get(c.b)!) }))
    .sort((a, b) => a.kb - a.ka - (b.kb - b.ka) || a.ka - b.ka);
  // Assign rows so brackets that overlap horizontally stack.
  const rows: { ka: number; kb: number }[][] = [];
  const bracketRows = brackets.map((b) => {
    let r = 0;
    while (rows[r]?.some((x) => !(b.kb < x.ka || b.ka > x.kb))) r++;
    (rows[r] ??= []).push(b);
    return r;
  });
  const nRows = rows.length;

  const titleH = o.title ? titleBand() : 4;
  const bracketBand = nRows * (TICK_PT * PT + 8);
  const labels = sets.map((s) => s.title);
  const plotGuessW = W * 0.75;
  const band = plotGuessW / sets.length;
  // Long category names wrap onto two lines first; only if that still doesn't fit do they rotate.
  const fits = (l: string) => textWidth(l, TICK_PT) <= band * 0.92;
  const wrapped = labels.map((l) => (fits(l) ? [l] : splitLabel(l)));
  const rotate = wrapped.some((lines) => lines.some((l) => !fits(l)));
  const nLines = rotate ? 1 : Math.max(...wrapped.map((w) => w.length));
  // Angled labels sit band × sin 45° apart; when that is tighter than a line of text, stand
  // them upright, and if even upright labels touch, set them smaller (down to 5 pt).
  const lineH = TICK_PT * PT * 1.2;
  const upright = rotate && band * Math.SQRT1_2 < lineH;
  const xPt = upright ? Math.max(5, Math.min(TICK_PT, band / (1.2 * PT))) : TICK_PT;
  const longest = Math.max(...labels.map((l) => textWidth(l, xPt)));
  const xLabelH = rotate ? Math.min(upright ? 90 : 70, longest * (upright ? 1 : 0.72) + 12) : nLines * TICK_PT * PT * 1.15 + 9;
  const xTitleH = o.xTitle ? LABEL_PT * PT + 6 : 0;

  const top = titleH + bracketBand;
  const bottom = H - xLabelH - xTitleH - 4;
  const y0 = niceY(lo, hi, o.yFromZero, 0, dataLo);
  const left = yAxisWidth(y0, o.yTitle) + 2;
  const right = W - 6;
  const y = breakScale(y0.range([bottom, top]), Y_BREAK);
  const x = scaleBand<number>()
    .domain(sets.map((_, k) => k))
    .range([left + 4, right])
    .paddingInner(o.style === 'bar' ? 0.35 : 0.3)
    .paddingOuter(0.25);
  const bw = x.bandwidth();
  const r = Math.max(2.2, Math.min(3.4, bw / 9)) * MARK;
  const r0 = r;
  const capW = Math.min(bw * 0.3, 10);
  // Before-after: one line per row (subject) joining its values across the columns.
  const pairLines =
    o.style === 'before-after'
      ? Array.from({ length: Math.max(0, ...sets.map((s) => s.rows.length)) }, (_, row) => {
          const pts = sets.map((s, k) => ({ k, v: s.rows[row] ?? null })).filter((p): p is { k: number; v: number } => p.v !== null);
          if (pts.length < 2) return null;
          return <polyline key={row} points={pts.map((p) => `${(x(p.k)! + bw / 2).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ')} fill="none" stroke="#8a8a96" strokeWidth={0.9} />;
        })
      : [];

  const body = sets.map((s, k) => {
    const d = stats[k];
    const cx = x(k)! + bw / 2;
    const color = colorOf(o.palette, s.i);
    const shape = shapeOf(s.i);
    const e = errorHalf(d, o.errorBar, s.i);
    const eLow = errorLow(d, o.errorBar, s.i);
    const points = o.showPoints ? beeswarm(s.vals, (v) => y(v), markR(s.i, r), bw * 0.42) : [];
    const pointMarks = points.map((p, j) => {
      const pl = ptLook(s.i, p.v);
      const pc = pl?.color ?? color;
      return (
        <Fragment key={j}>
          <path
            d={shapePath(pl?.shape ?? shape, markR(s.i, r))}
            fillOpacity={fillOf(s.i)}
            transform={`translate(${(cx + p.dx).toFixed(2)},${y(p.v).toFixed(2)})`}
            fill={o.style === 'bar' ? '#fff' : markFill(s.i, pc)}
            stroke={o.style === 'bar' || SERIES[s.i]?.open ? pc : '#fff'}
            strokeWidth={o.style === 'bar' || SERIES[s.i]?.open ? 1.1 : 0.6}
            data-el="point"
            data-i={s.i}
            data-v={p.v}
          >
            <title>{`${s.title}: ${p.v}`}</title>
          </path>
          {pl?.label && <PtLabel x={cx + p.dx} y={y(p.v)} r={markR(s.i, r)} text={pl.label} />}
        </Fragment>
      );
    });
    if (o.showPoints) for (const g of GHOSTS) if (g.i === s.i) pointMarks.push(ghostMark(g, cx, y(g.v), r, color, `${s.title}: ${g.v} (excluded)`));
    const hasErr = hasErrBars(o.errorBar, s.i) && ((Number.isFinite(e) && e > 0) || (Number.isFinite(eLow) && eLow > 0));
    if (o.style === 'bar') {
      const yb = y(Math.max(y.domain()[0], 0));
      const ym = y(d.mean);
      return (
        <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
          <rect x={x(k)} width={bw} y={Math.min(yb, ym)} height={Math.abs(yb - ym)} {...barFill(s.i, color, 0.18)} stroke={color} strokeWidth={1.4}>
            <title>{`${s.title}: mean ${d.mean.toPrecision(4)}, n=${d.n}`}</title>
          </rect>
          {pointMarks}
          {hasErr && (
            <g stroke="#000" strokeWidth={AXIS}>
              <line x1={cx} x2={cx} y1={ym} y2={y(d.mean + (d.mean >= 0 ? e : -e))} />
              <line x1={cx - capW / 2} x2={cx + capW / 2} y1={y(d.mean + (d.mean >= 0 ? e : -e))} y2={y(d.mean + (d.mean >= 0 ? e : -e))} />
            </g>
          )}
        </g>
      );
    }
    if (o.style === 'violin') {
      return (
        <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
          {violinShape(s.vals, d, cx, bw * 0.46, y, color, s.title)}
          {o.showPoints && <g opacity={0.85}>{pointMarks}</g>}
        </g>
      );
    }
    if (o.style === 'before-after') {
      return (
        <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
          <rect data-screen-only x={x(k)} width={bw} y={top} height={Math.max(1, bottom - top)} fill="transparent" />
          {s.rows.map((v, r) =>
            v === null ? null : (() => {
              const pl = ptLook(s.i, v);
              const pc = pl?.color ?? color;
              return (
                <Fragment key={r}>
                  <path d={shapePath(pl?.shape ?? shape, markR(s.i, r0))} fillOpacity={fillOf(s.i)} transform={`translate(${cx.toFixed(2)},${y(v).toFixed(2)})`} fill={markFill(s.i, pc)} stroke={SERIES[s.i]?.open ? pc : '#fff'} strokeWidth={SERIES[s.i]?.open ? 1.1 : 0.6} data-el="point" data-i={s.i} data-v={v}>
                    <title>{`${s.title}, ${table.rowTitles?.[r] || `row ${r + 1}`}: ${v}`}</title>
                  </path>
                  {pl?.label && <PtLabel x={cx} y={y(v)} r={markR(s.i, r0)} text={pl.label} />}
                </Fragment>
              );
            })(),
          )}
        </g>
      );
    }
    if (o.style === 'box') {
      const bxw = bw * 0.6;
      return (
        <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
          <g stroke={color} strokeWidth={1.4} fill="none">
            <line x1={cx} x2={cx} y1={y(d.max)} y2={y(d.q3)} />
            <line x1={cx} x2={cx} y1={y(d.q1)} y2={y(d.min)} />
            <line x1={cx - capW / 2} x2={cx + capW / 2} y1={y(d.max)} y2={y(d.max)} />
            <line x1={cx - capW / 2} x2={cx + capW / 2} y1={y(d.min)} y2={y(d.min)} />
            <rect x={cx - bxw / 2} width={bxw} y={y(d.q3)} height={Math.max(0.5, y(d.q1) - y(d.q3))} fill={color} fillOpacity={0.14}>
              <title>{`${s.title}: median ${d.median}, IQR ${d.q1}–${d.q3}`}</title>
            </rect>
            <line x1={cx - bxw / 2} x2={cx + bxw / 2} y1={y(d.median)} y2={y(d.median)} strokeWidth={2} />
          </g>
          {o.showPoints && <g opacity={0.85}>{pointMarks}</g>}
        </g>
      );
    }
    // Scatter dot plot with mean and error bar.
    const meanW = bw * 0.55;
    return (
      <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
        {/* The whole column is the target, so a dot plot's thin lines are easy to hit. */}
        <rect data-screen-only x={x(k)} width={bw} y={top} height={Math.max(1, bottom - top)} fill="transparent" />
        {pointMarks}
        <g stroke="#000" strokeWidth={AXIS * 1.3} strokeLinecap="butt">
          <line x1={cx - meanW / 2} x2={cx + meanW / 2} y1={y(d.mean)} y2={y(d.mean)} />
          {hasErr && (() => {
            const ew = errWOf(s.i);
            const cw = capOf(s.i, capW);
            return (
              <>
                <line x1={cx} x2={cx} y1={y(d.mean - eLow)} y2={y(d.mean + e)} strokeWidth={ew} />
                {cw > 0 && e > 0 && <line x1={cx - cw / 2} x2={cx + cw / 2} y1={y(d.mean + e)} y2={y(d.mean + e)} strokeWidth={ew} />}
                {cw > 0 && eLow > 0 && <line x1={cx - cw / 2} x2={cx + cw / 2} y1={y(d.mean - eLow)} y2={y(d.mean - eLow)} strokeWidth={ew} />}
              </>
            );
          })()}
        </g>
      </g>
    );
  });

  const rowH = TICK_PT * PT + 8;
  const bracketMarks = brackets.map((b, j) => {
    const row = bracketRows[j];
    const yb = top - 4 - row * rowH;
    const xa = x(b.ka)! + bw / 2 + 1;
    const xb = x(b.kb)! + bw / 2 - 1;
    const label = o.pLabel === 'p' ? pEq(b.p) : pStars(b.p);
    return (
      <g key={j} data-el="bracket" data-a={b.a} data-b={b.b} tabIndex={-1} transform={mv('brackets')}>
        <path d={`M${xa},${yb + 4}V${yb}H${xb}V${yb + 4}`} fill="none" stroke="#000" strokeWidth={AXIS} />
        <text x={(xa + xb) / 2} y={yb - 2} textAnchor="middle" fontSize={(label === 'ns' || o.pLabel === 'p' ? TICK_PT : TICK_PT + 2) * PT}>
          {label}
        </text>
      </g>
    );
  });

  const xAxisY = bottom;
  return (
    <g>
      {o.title && (
        <text x={(left + right) / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      <YAxis y={y} left={left} top={top} bottom={bottom} title={o.yTitle} right={right} />
      {o.zeroLine && <ZeroLine y={y} left={left} right={right} />}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
      <rect data-screen-only x={left} y={xAxisY - 3} width={Math.max(1, right - left)} height={xLabelH + 3} fill="transparent" />
      <line x1={left} x2={right} y1={xAxisY} y2={xAxisY} {...axisStroke()} strokeLinecap="square" />
      {y.domain()[0] < 0 && y.domain()[1] > 0 && <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#000" strokeWidth={0.6} strokeDasharray="2 2" />}
      {sets.map((s, k) => {
        const cx = x(k)! + bw / 2;
        return (
          <g key={s.i} transform={`translate(${cx},${xAxisY})`}>
            <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
            {rotate ? (
              <text
                transform={upright ? `translate(0,${TICK + 3}) rotate(-90)` : `translate(4,${TICK + 4}) rotate(-45)`}
                textAnchor="end"
                dy={upright ? '0.35em' : '0.71em'}
                fontSize={xPt * PT}
                data-tick="ds"
                data-i={s.i}
              >
                {s.title}
              </text>
            ) : (
              <text y={TICK + 3} textAnchor="middle" fontSize={TICK_PT * PT} data-tick="ds" data-i={s.i}>
                {wrapped[k].map((line, li) => (
                  <tspan key={li} x={0} dy={li === 0 ? '0.71em' : '1.15em'}>
                    {line}
                  </tspan>
                ))}
              </text>
            )}
          </g>
        );
      })}
      </g>
      {o.xTitle && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
      {pairLines.length > 0 && <g data-el="pairs">{pairLines}</g>}
      {body}
      {BreakBand({ y, left, right })}
      {bracketMarks}
    </g>
  );
}

// ---------------------------------------------------------------- XY graphs

function xyGraph(table: DataTable, graph: Graph, W: number, H: number, fitOut: AnalysisOutput | null) {
  const o = graph.options;
  type Pt = { x: number; xe: number; mean: number; err: number; errLow: number; reps: number[] };
  // Horizontal error bars from the table's X error column, unless the graph hides them.
  const xErrOf = (r: number) => (table.kind === 'xy' && table.xErr && o.xErrorBars !== false ? Math.abs(table.xErr[r] ?? 0) || 0 : 0);
  const series = table.datasets.map((ds, i) => {
    const pts: Pt[] = [];
    ds.values.forEach((_row, r) => {
      const xv = table.x[r];
      if (xv === null || xv === undefined) return;
      const d = cellStats(table, i, r);
      if (!d) return;
      const ok = d.n > 1 || d.up !== undefined;
      const e = ok ? errorHalf(d, o.errorBar, i) : 0;
      const el = ok ? errorLow(d, o.errorBar, i) : 0;
      pts.push({ x: xv, xe: xErrOf(r), mean: d.mean, err: Number.isFinite(e) ? e : 0, errLow: Number.isFinite(el) ? el : 0, reps: d.points });
    });
    pts.sort((a, b) => a.x - b.x);
    return { i, title: ds.title, pts };
  }).filter((s) => s.pts.length);
  if (!series.length) return <EmptyNote W={W} H={H} text="Enter X and Y values to draw this graph" />;

  // Data sets marked for the right-hand axis get their own Y scale (only when some stay on the left).
  const onRight = (i: number) => !!SERIES[i]?.rightAxis;
  const hasRight = series.some((s) => onRight(s.i)) && series.some((s) => !onRight(s.i));
  let xlo = Infinity, xhi = -Infinity;
  const ext = [0, 1].map(() => ({ lo: Infinity, hi: -Infinity, dataLo: Infinity }));
  for (const s of series)
    for (const p of s.pts) {
      // A log axis can't reach zero, so an error bar that would cross it doesn't widen the axis.
      xlo = Math.min(xlo, p.x, o.xLog && p.x - p.xe <= 0 ? p.x : p.x - p.xe);
      xhi = Math.max(xhi, p.x + p.xe);
      const e = ext[hasRight && onRight(s.i) ? 1 : 0];
      const showReps = o.showPoints && o.errorBar === 'none';
      e.lo = Math.min(e.lo, p.mean - p.errLow, ...(showReps ? p.reps : []));
      e.dataLo = Math.min(e.dataLo, p.mean, ...(showReps ? p.reps : []));
      e.hi = Math.max(e.hi, p.mean + p.err, ...(showReps ? p.reps : []));
    }
  const { lo: ylo, hi: yhi, dataLo: ydataLo } = ext[0];

  const showLegend = series.length > 1 && graph.options.legend !== false;
  const legendTitle = (s: { i: number; title: string }) => (hasRight && onRight(s.i) ? `${s.title} (right axis)` : s.title);
  const side = sideLegend(series.map(legendTitle), 26);
  const legendW = showLegend && !LEGEND_TOP ? side.width : 0;
  const titleH0 = o.title ? titleBand() : 6;
  const topLegend = showLegend && LEGEND_TOP ? legendRows(series.map(legendTitle), W - 16, 14) : null;
  const titleH = titleH0 + (topLegend?.height ?? 0);
  const bottom = H - (TICK_PT * PT + 10) - (o.xTitle ? LABEL_PT * PT + 8 : 0) - 2;
  const y0 = niceY(ylo, yhi, o.yFromZero, 0, ydataLo);
  const left = yAxisWidth(y0, o.yTitle) + 2;
  // The right axis is always automatic and linear; the typed range, step and log setting are the left axis's.
  let y2: ReturnType<typeof scaleLinear<number, number>> | null = null;
  if (hasRight) {
    const saved = { Y_RANGE, Y_LOG, Y_STEP, Y_TICKS };
    Y_RANGE = {};
    Y_LOG = false;
    Y_STEP = 0;
    Y_TICKS = null;
    y2 = niceY(ext[1].lo, ext[1].hi, o.yFromZero, 0, ext[1].dataLo);
    ({ Y_RANGE, Y_LOG, Y_STEP, Y_TICKS } = saved);
  }
  const rightW = y2 ? rightAxisWidth(y2, o.y2Title ?? '') : 0;
  const right = W - 6 - legendW - rightW;
  const y = breakScale(y0.range([bottom, titleH]), Y_BREAK);
  y2?.range([bottom, titleH]);
  const yFor = (i: number) => (y2 && onRight(i) ? y2 : y);
  // A log axis needs every X above zero; otherwise fall back to linear rather than drop points.
  // Date X values: a calendar axis that starts near the first date, never at 1970.
  const dateX = table.kind === 'xy' && table.xDate ? table.xDate : null;
  const logX = !dateX && !!o.xLog && xlo > 0;
  const x = logX
    ? scaleLog()
        .domain([10 ** Math.floor(Math.log10(xlo)), 10 ** Math.ceil(Math.log10(xhi === xlo ? xlo * 10 : xhi))])
        .range([left, right])
    : dateX
      ? dateScale(o, xlo, xhi).range([left, right])
      : xLinear(o, xlo, xhi).range([left, right]);
  const xDateTicks = dateX ? dateTicks(x.domain()[0], x.domain()[1], Math.max(2, Math.floor((right - left) / (dateX === 'datetime' ? 72 : 52)))) : null;
  const xOwn = dateX ? null : cleanTicks(o.xTicks);
  const xticks = xOwn ? inDomain(xOwn, x.domain()) : xDateTicks ? xDateTicks.map((t) => t.v) : logX ? decades(x.domain(), right - left) : stepTicks(x.domain(), o.xStep) ?? fewerTicks(x, (ts) => xLabelsFit(x, ts));
  const xClip = o.xMin != null || o.xMax != null || o.yMin != null || o.yMax != null;
  const xMinorN = Math.max(0, Math.min(9, Math.round(o.xMinor ?? 0)));
  const xminor = logX && !xMinorN ? minorLogTicks(x.domain()) : minorTicks(xticks, xMinorN, x.domain(), logX);
  const xstep = xticks.length > 1 ? xticks[1] - xticks[0] : 1;
  const r = 3 * MARK;
  // Fitted curves are sampled across the axis (a straight line is a curve on a log axis, and vice versa).
  const curvePath = (c: Curve, y: (v: number) => number) => {
    const [d0, d1] = x.domain();
    const n = 160;
    const pts: string[] = [];
    for (let k = 0; k <= n; k++) {
      const xv = logX ? 10 ** (Math.log10(d0) + ((Math.log10(d1) - Math.log10(d0)) * k) / n) : d0 + ((d1 - d0) * k) / n;
      if (c.logX && xv <= 0) continue;
      const yv = c.f(c.logX ? Math.log10(xv) : xv);
      if (!Number.isFinite(yv)) continue;
      pts.push(`${x(xv).toFixed(2)},${y(yv).toFixed(2)}`);
    }
    return pts.join(' ');
  };
  const curves = fitOut?.curves ?? [];
  // The fit's 95% confidence band, as a closed shape from the upper edge back along the lower.
  const bandPath = (c: Curve, y: (v: number) => number) => {
    if (!c.band) return '';
    const [d0, d1] = x.domain();
    const n = 120;
    const up: string[] = [];
    const down: string[] = [];
    for (let k = 0; k <= n; k++) {
      const xv = logX ? 10 ** (Math.log10(d0) + ((Math.log10(d1) - Math.log10(d0)) * k) / n) : d0 + ((d1 - d0) * k) / n;
      if (c.logX && xv <= 0) continue;
      const xx = c.logX ? Math.log10(xv) : xv;
      const yv = c.f(xx);
      const h = c.band(xx);
      if (!Number.isFinite(yv) || !Number.isFinite(h)) continue;
      up.push(`${x(xv).toFixed(2)},${y(yv + h).toFixed(2)}`);
      down.push(`${x(xv).toFixed(2)},${y(yv - h).toFixed(2)}`);
    }
    return up.length > 1 ? `M${up.join('L')}L${down.reverse().join('L')}Z` : '';
  };
  const equations = o.fitEquation ? curves.filter((c) => c.label && series.some((s) => s.i === c.datasetIndex)) : [];

  return (
    <g>
      {o.title && (
        <text x={(left + right) / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={o.yTitle} right={right} />
      {o.zeroLine && <ZeroLine y={y} left={left} right={right} />}
      <XGrid xs={xticks.map((t) => x(t))} top={titleH} bottom={bottom} />
      {y2 && RightYAxis({ y: y2, right, top: titleH, bottom, title: o.y2Title ?? '' })}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
      <rect data-screen-only x={left} y={bottom - 3} width={Math.max(1, right - left)} height={TICK_PT * PT + 13} fill="transparent" />
      <line x1={left} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
      {xminor.map((t) => (
        <line key={`m${t}`} x1={x(t)} x2={x(t)} y1={bottom + tickSpan(TICK * 0.55)[0]} y2={bottom + tickSpan(TICK * 0.55)[1]} {...axisStroke(0.8)} />
      ))}
      {xticks.map((t) => (
        <g key={t} transform={`translate(${x(t)},${bottom})`}>
          <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
          <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={TICK_PT * PT}>
            {ownLabel(xOwn, o.xTickLabels, t) ?? (logX ? <PowerOfTen v={t} /> : xDateTicks ? xDateTicks.find((d) => d.v === t)?.label : fmtTick(t, xstep))}
          </text>
        </g>
      ))}
      </g>
      {o.xTitle && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
      <defs>
        <clipPath id={`clip-${graph.id}`}>
          <rect x={left - 4} y={titleH - 4} width={right - left + 8} height={bottom - titleH + 8} />
        </clipPath>
      </defs>
      {series.map((s) => {
        const y = yFor(s.i);
        const color = colorOf(o.palette, s.i);
        const shape = shapeOf(s.i);
        const fit = curves.find((f) => f.datasetIndex === s.i);
        const showReps = o.showPoints && o.errorBar === 'none';
        return (
          <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1} clipPath={xClip ? `url(#clip-${graph.id})` : undefined}>
            {fit && o.fitBand && fit.band && <path d={bandPath(fit, y)} clipPath={`url(#clip-${graph.id})`} fill={color} fillOpacity={0.13} stroke="none" />}
            {fit && (
              <g data-el="curve" data-i={s.i}>
                <polyline points={curvePath(fit, y)} fill="none" stroke="transparent" strokeWidth={8} data-screen-only />
                <polyline clipPath={`url(#clip-${graph.id})`} points={curvePath(fit, y)} fill="none" stroke={color} {...fitProps(s.i)} />
              </g>
            )}
            {o.style === 'area' && s.pts.length > 1 && (() => {
              const [b0, b1] = y.domain();
              const base = y(Math.max(Math.min(b0, b1), Math.min(Math.max(b0, b1), 0)));
              const line = s.pts.map((p) => `${x(p.x).toFixed(2)},${y(p.mean).toFixed(2)}`);
              return (
                <path
                  d={`M${x(s.pts[0].x).toFixed(2)},${base.toFixed(2)}L${line.join('L')}L${x(s.pts[s.pts.length - 1].x).toFixed(2)},${base.toFixed(2)}Z`}
                  fill={color}
                  fillOpacity={series.length > 1 ? 0.18 : 0.25}
                  stroke="none"
                />
              );
            })()}
            {(o.style === 'points-line' || o.style === 'area') && (!fit || o.lineWithFit) && (
              <polyline
                points={s.pts.map((p) => `${x(p.x)},${y(p.mean)}`).join(' ')}
                fill="none"
                stroke={color}
                {...(fit ? lineProps(s.i, 1.1, o.lineWithFitDash ?? 'dash') : lineProps(s.i))}
                strokeOpacity={fit ? 0.8 : undefined}
              />
            )}
            {s.pts.map((p, j) => {
              if (!(p.xe > 0)) return null;
              const a = x(logX ? Math.max(x.domain()[0], p.x - p.xe) : p.x - p.xe);
              const b = x(p.x + p.xe);
              const yy = y(p.mean);
              return (
                <g key={`xe${j}`} stroke={color} strokeWidth={errWOf(s.i)} data-el="x-error">
                  <line x1={a} x2={b} y1={yy} y2={yy} />
                  {capOf(s.i, 6) > 0 && <line x1={a} x2={a} y1={yy - capOf(s.i, 6) / 2} y2={yy + capOf(s.i, 6) / 2} />}
                  {capOf(s.i, 6) > 0 && <line x1={b} x2={b} y1={yy - capOf(s.i, 6) / 2} y2={yy + capOf(s.i, 6) / 2} />}
                </g>
              );
            })}
            {hasErrBars(o.errorBar, s.i) &&
              s.pts.map((p, j) =>
                p.err > 0 || p.errLow > 0 ? (
                  <g key={j} stroke={color} strokeWidth={errWOf(s.i)}>
                    <line x1={x(p.x)} x2={x(p.x)} y1={y(p.mean - p.errLow)} y2={y(p.mean + p.err)} />
                    {capOf(s.i, 6) > 0 && p.err > 0 && <line x1={x(p.x) - capOf(s.i, 6) / 2} x2={x(p.x) + capOf(s.i, 6) / 2} y1={y(p.mean + p.err)} y2={y(p.mean + p.err)} />}
                    {capOf(s.i, 6) > 0 && p.errLow > 0 && <line x1={x(p.x) - capOf(s.i, 6) / 2} x2={x(p.x) + capOf(s.i, 6) / 2} y1={y(p.mean - p.errLow)} y2={y(p.mean - p.errLow)} />}
                  </g>
                ) : null,
              )}
            {(showReps ? s.pts.flatMap((p) => p.reps.map((v) => ({ x: p.x, v, mean: false }))) : s.pts.map((p) => ({ x: p.x, v: p.mean, mean: true }))).map((p, j) => {
              const pl = ptLook(s.i, p.v, p.x, p.mean);
              const pc = pl?.color ?? color;
              return (
                <Fragment key={j}>
                  <path d={shapePath(pl?.shape ?? shape, markR(s.i, r))} fillOpacity={fillOf(s.i)} transform={`translate(${x(p.x).toFixed(2)},${y(p.v).toFixed(2)})`} fill={markFill(s.i, pc)} stroke={SERIES[s.i]?.open ? pc : '#fff'} strokeWidth={SERIES[s.i]?.open ? 1.1 : 0.6} data-el="point" data-i={s.i} data-x={p.x} data-v={p.v}>
                    <title>{`${s.title}: X=${p.x}, Y=${+p.v.toPrecision(6)}`}</title>
                  </path>
                  {pl?.label && <PtLabel x={x(p.x)} y={y(p.v)} r={markR(s.i, r)} text={pl.label} />}
                </Fragment>
              );
            })}
            {GHOSTS.filter((g) => g.i === s.i && g.x !== null).map((g) => ghostMark(g, x(g.x!), y(g.v), r, color, `${s.title}: X=${g.x}, Y=${g.v} (excluded)`))}
          </g>
        );
      })}
      {BreakBand({ y, left, right })}
      {equations.length > 0 && (
        <g data-el="equation" fontSize={TICK_PT * PT} tabIndex={-1} transform={mv('equation')}>
          {equations.map((c, k) => (
            <text key={c.datasetIndex} x={left + 8} y={titleH + 4 + TICK_PT * PT * (k + 1) * 1.3} fill={equations.length > 1 ? colorOf(o.palette, c.datasetIndex) : '#000'}>
              {c.label}
            </text>
          ))}
        </g>
      )}
      {showLegend && (
        <g transform={withMove('legend', topLegend ? `translate(8,${titleH0 + 2 + (TICK_PT * PT) / 2})` : `translate(${right + rightW + 12},${titleH + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          <LegendFrame w={topLegend ? topLegend.width + 6 : side.width - 2} h={topLegend ? topLegend.rowsH : side.height} />
          {series.map((s, k) => (
            <g key={s.i} transform={legendAt(`i${s.i}`, topLegend ? `translate(${topLegend.pos[k].x},${topLegend.pos[k].y})` : side.at(k))} data-el="legend-item" data-i={s.i}>
              <line x1={0} x2={14} stroke={colorOf(o.palette, s.i)} {...lineProps(s.i)} />
              <path d={shapePath(shapeOf(s.i), Math.min(markR(s.i, r), 5))} fillOpacity={fillOf(s.i)} transform="translate(7,0)" fill={markFill(s.i, colorOf(o.palette, s.i))} stroke={colorOf(o.palette, s.i)} strokeWidth={SERIES[s.i]?.open ? 1.1 : 0} />
              <text x={19} dy="0.32em" fontSize={LEG_PT * PT}>
                {legendTitle(s)}
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

/** XY linear X scale: the person's range where set, else a nice automatic one. */
/** A date axis: the data's span with a little room at each end, or the typed range. */
function dateScale(o: Graph['options'], xlo: number, xhi: number) {
  const pad = xhi > xlo ? (xhi - xlo) * 0.03 : 1;
  return scaleLinear().domain([o.xMin ?? xlo - pad, o.xMax ?? xhi + pad]);
}

function xLinear(o: Graph['options'], xlo: number, xhi: number) {
  const own = cleanTicks(o.xTicks);
  const a = o.xMin ?? Math.min(0, xlo, own?.[0] ?? Infinity);
  const b = o.xMax ?? Math.max(xhi === xlo ? xlo + 1 : xhi, own?.[own.length - 1] ?? -Infinity);
  const sc = scaleLinear().domain([a, b > a ? b : a + 1]);
  return o.xMin == null && o.xMax == null && !own ? sc.nice(6) : sc;
}

/** Typed ticks, sorted, without repeats or non-numbers; null when there are none. */
export function cleanTicks(ts: number[] | null | undefined): number[] | null {
  const out = [...new Set((ts ?? []).filter((v) => Number.isFinite(v)))].sort((a, b) => a - b);
  return out.length ? out : null;
}

/** The ticks that fall on the axis. */
function inDomain(ts: number[], [a, b]: number[]): number[] {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const eps = (hi - lo) * 1e-9;
  return ts.filter((t) => t >= lo - eps && t <= hi + eps);
}

/**
 * `n` minor ticks evenly between each pair of major ticks, and on past the first and last
 * major tick at the same spacing, as far as the axis goes. Even in log space on a log axis.
 */
export function minorTicks(major: number[], n: number, domain: number[], log = false): number[] {
  if (n <= 0 || major.length < 2) return [];
  const f = log ? Math.log10 : (v: number) => v;
  const g = log ? (v: number) => 10 ** v : (v: number) => v;
  const lo = Math.min(...domain.map(f));
  const hi = Math.max(...domain.map(f));
  const m = major.map(f);
  const out: number[] = [];
  const fill = (a: number, b: number) => {
    for (let k = 1; k <= n; k++) {
      const v = a + ((b - a) * k) / (n + 1);
      if (v > lo + 1e-12 && v < hi - 1e-12) out.push(g(v));
    }
  };
  for (let i = 1; i < m.length; i++) fill(m[i - 1], m[i]);
  const s0 = m[1] - m[0];
  const s1 = m[m.length - 1] - m[m.length - 2];
  for (let a = m[0] - s0; a + s0 > lo && s0 > 0; a -= s0) fill(a, a + s0);
  for (let a = m[m.length - 1]; a < hi && s1 > 0; a += s1) fill(a, a + s1);
  return out;
}

/** Ticks every `step` across a domain, or null for automatic. */
function stepTicks([a, b]: number[], step: number | null | undefined): number[] | null {
  if (!step || step <= 0 || (b - a) / step > 60) return null;
  const out: number[] = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Powers of ten across a log axis domain. */
function decades([d0, d1]: number[], widthPx: number): number[] {
  const out: number[] = [];
  for (let e = Math.round(Math.log10(d0)); e <= Math.round(Math.log10(d1)); e++) out.push(10 ** e);
  // Label every other (or third) decade when labels would touch, as journals do.
  const perDecade = widthPx / Math.max(1, out.length - 1);
  const every = Math.ceil(34 / perDecade);
  return every > 1 ? out.filter((_, i) => i % every === 0) : out;
}

function minorLogTicks([d0, d1]: number[]): number[] {
  const out: number[] = [];
  for (let e = Math.round(Math.log10(d0)); e < Math.round(Math.log10(d1)); e++) for (let m = 2; m <= 9; m++) out.push(m * 10 ** e);
  return out;
}

/** 10 with a superscript exponent; 1, 10 and 100 stay plain. */
function PowerOfTen({ v }: { v: number }) {
  const e = Math.round(Math.log10(v));
  if (e >= 0 && e <= 2) return <>{String(10 ** e)}</>;
  return (
    <>
      10
      <tspan dy="-0.45em" fontSize={TICK_PT * PT * 0.75}>
        {String(e).replace('-', '−')}
      </tspan>
    </>
  );
}

// ---------------------------------------------------------------- Grouped and contingency graphs

/** Clusters of bars (or dot plots): one cluster per row, one bar per data set, with a legend. */
function groupedGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const num = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
  const nRows = Math.max(0, ...table.datasets.map((d) => d.values.length));
  const rows = Array.from({ length: nRows }, (_, r) => r).filter((r) => table.datasets.some((d) => d.values[r]?.some(num)));
  const sets = table.datasets.map((d, i) => ({ i, title: d.title })).filter((s) => rows.some((r) => table.datasets[s.i].values[r]?.some(num)));
  if (!rows.length || !sets.length) return <EmptyNote W={W} H={H} text="Enter data to draw this graph" />;
  const stats = rows.map((r) => sets.map((s) => cellStats(table, s.i, r)));
  let lo = Infinity, hi = -Infinity, dataLo = Infinity;
  rows.forEach((_r, a) =>
    sets.forEach((_s, b) => {
      const d = stats[a][b];
      if (!d) return;
      const ok = d.n > 1 || d.up !== undefined;
      const e = ok ? errorHalf(d, o.errorBar, sets[b].i) || 0 : 0;
      const el = ok ? errorLow(d, o.errorBar, sets[b].i) || 0 : 0;
      lo = Math.min(lo, d.mean - el, o.showPoints ? d.min : Infinity);
      dataLo = Math.min(dataLo, d.mean, o.showPoints ? d.min : Infinity);
      hi = Math.max(hi, d.mean + e, o.showPoints ? d.max : -Infinity);
    }),
  );
  // Stacked bars: each row's means pile up, positives upward and negatives downward.
  const isStacked = o.style === 'stacked';
  const stackBase = rows.map((_r, a) => {
    let up = 0;
    let down = 0;
    return sets.map((_s, b) => {
      const m = stats[a][b]?.mean;
      if (m === undefined || !Number.isFinite(m)) return null;
      const from = m >= 0 ? up : down;
      if (m >= 0) up += m;
      else down += m;
      return { from, to: from + m };
    });
  });
  if (isStacked) {
    const ends = stackBase.flat().flatMap((e) => (e ? [e.from, e.to] : []));
    lo = Math.min(0, ...ends);
    hi = Math.max(0, ...ends);
    dataLo = lo;
  }
  const showLegend = sets.length > 1 && graph.options.legend !== false;
  const side = sideLegend(sets.map((s) => s.title), 24);
  const legendW = showLegend && !LEGEND_TOP ? side.width : 0;
  const titleH0 = o.title ? titleBand() : 4;
  const topLegend = showLegend && LEGEND_TOP ? legendRows(sets.map((s) => s.title), W - 16, 9) : null;
  const titleH = titleH0 + (topLegend?.height ?? 0);
  const labels = rows.map((r) => table.rowTitles?.[r] || `Row ${r + 1}`);
  const xLabelH = TICK_PT * PT * 1.15 + 9;
  const xTitleH = o.xTitle ? LABEL_PT * PT + 6 : 0;
  const bottom = H - xLabelH - xTitleH - 4;
  const y0 = niceY(lo, hi, o.yFromZero, 0, dataLo);
  const left = yAxisWidth(y0, o.yTitle) + 2;
  const right = W - 6 - legendW;
  const y = breakScale(y0.range([bottom, titleH]), Y_BREAK);
  const outer = scaleBand<number>().domain(rows.map((_, k) => k)).range([left + 4, right]).paddingInner(0.25).paddingOuter(0.15);
  const inner = scaleBand<number>().domain(sets.map((_, k) => k)).range([0, outer.bandwidth()]).paddingInner(0.12);
  const bw = inner.bandwidth();
  const rr = Math.max(1.6, Math.min(2.8, bw / 6)) * MARK;
  const capW = Math.min(bw * 0.4, 8);
  const isBar = o.style === 'bar' || isStacked;
  const stackW = outer.bandwidth() * 0.62;
  return (
    <g>
      {o.title && (
        <text x={(left + right) / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={o.yTitle} right={right} />
      {o.zeroLine && <ZeroLine y={y} left={left} right={right} />}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
      <rect data-screen-only x={left} y={bottom - 3} width={Math.max(1, right - left)} height={xLabelH + 3} fill="transparent" />
      <line x1={left} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
      {rows.map((_, a) => {
        const cx = outer(a)! + outer.bandwidth() / 2;
        return (
          <g key={a} transform={`translate(${cx},${bottom})`}>
            <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
            <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={TICK_PT * PT} data-tick="row" data-row={rows[a]}>
              {labels[a]}
            </text>
          </g>
        );
      })}
      </g>
      {o.xTitle && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
      {rows.map((_r, a) =>
        sets.map((s, b) => {
          const d = stats[a][b];
          if (!d) return null;
          if (isStacked) {
            const seg = stackBase[a][b];
            if (!seg) return null;
            const color = colorOf(o.palette, s.i);
            const sx = outer(a)! + (outer.bandwidth() - stackW) / 2;
            return (
              <g key={`${a}-${b}`} data-el="series" data-i={s.i}>
                <rect x={sx} width={stackW} y={Math.min(y(seg.from), y(seg.to))} height={Math.abs(y(seg.from) - y(seg.to))} {...barFill(s.i, color, 0.55)} stroke={color} strokeWidth={1}>
                  <title>{`${labels[a]}, ${s.title}: mean ${+d.mean.toPrecision(4)}, n=${d.n}`}</title>
                </rect>
              </g>
            );
          }
          const x0 = outer(a)! + inner(b)!;
          const cx = x0 + bw / 2;
          const color = colorOf(o.palette, s.i);
          const shape = shapeOf(s.i);
          const ok = d.n > 1 || d.up !== undefined;
          const e = ok ? errorHalf(d, o.errorBar, s.i) : 0;
          const eLow = ok ? errorLow(d, o.errorBar, s.i) : 0;
          const hasErr = hasErrBars(o.errorBar, s.i) && ((Number.isFinite(e) && e > 0) || (Number.isFinite(eLow) && eLow > 0));
          const yb = y(Math.max(y.domain()[0], 0));
          const ym = y(d.mean);
          const pts = o.showPoints && d.points.length > 1 ? beeswarm(d.points, (v) => y(v), markR(s.i, rr), bw * 0.4) : [];
          return (
            <g key={`${a}-${b}`} data-el="series" data-i={s.i}>
              {isBar ? (
                <rect x={x0} width={bw} y={Math.min(yb, ym)} height={Math.abs(yb - ym)} {...barFill(s.i, color, 0.22)} stroke={color} strokeWidth={1.2}>
                  <title>{`${labels[a]}, ${s.title}: mean ${+d.mean.toPrecision(4)}, n=${d.n}`}</title>
                </rect>
              ) : (
                <line x1={cx - bw * 0.3} x2={cx + bw * 0.3} y1={ym} y2={ym} stroke="#000" strokeWidth={AXIS * 1.3} />
              )}
              {pts.map((p, j) => {
                const pl = ptLook(s.i, p.v, undefined, false, a);
                const pc = pl?.color ?? color;
                return (
                  <Fragment key={j}>
                    <path d={shapePath(pl?.shape ?? shape, markR(s.i, rr))} fillOpacity={isBar ? undefined : fillOf(s.i)} transform={`translate(${(cx + p.dx).toFixed(2)},${y(p.v).toFixed(2)})`} fill={isBar ? '#fff' : markFill(s.i, pc)} stroke={isBar || SERIES[s.i]?.open ? pc : '#fff'} strokeWidth={isBar || SERIES[s.i]?.open ? 0.9 : 0.5} data-el="point" data-i={s.i} data-v={p.v} />
                    {pl?.label && <PtLabel x={cx + p.dx} y={y(p.v)} r={markR(s.i, rr)} text={pl.label} />}
                  </Fragment>
                );
              })}
              {hasErr && (() => {
                const cw = capOf(s.i, capW);
                return (
                  <g stroke="#000" strokeWidth={errWOf(s.i)}>
                    <line x1={cx} x2={cx} y1={isBar ? ym : y(d.mean - eLow)} y2={y(d.mean + (d.mean >= 0 ? e : -eLow))} />
                    {cw > 0 && (d.mean >= 0 ? e : eLow) > 0 && <line x1={cx - cw / 2} x2={cx + cw / 2} y1={y(d.mean + (d.mean >= 0 ? e : -eLow))} y2={y(d.mean + (d.mean >= 0 ? e : -eLow))} />}
                    {cw > 0 && !isBar && eLow > 0 && <line x1={cx - cw / 2} x2={cx + cw / 2} y1={y(d.mean - eLow)} y2={y(d.mean - eLow)} />}
                  </g>
                );
              })()}
            </g>
          );
        }),
      )}
      {BreakBand({ y, left, right })}
      {showLegend && (
        <g transform={withMove('legend', topLegend ? `translate(8,${titleH0 + 2 + (TICK_PT * PT) / 2})` : `translate(${right + 10},${titleH + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          <LegendFrame w={topLegend ? topLegend.width + 6 : side.width} h={topLegend ? topLegend.rowsH : side.height} />
          {sets.map((s, k) => (
            <g key={s.i} transform={legendAt(`i${s.i}`, topLegend ? `translate(${topLegend.pos[k].x},${topLegend.pos[k].y})` : side.at(k))} data-el="legend-item" data-i={s.i}>
              <rect x={0} y={-4} width={9} height={8} {...(isBar ? barFill(s.i, colorOf(o.palette, s.i), isStacked ? 0.55 : 0.22) : { fill: colorOf(o.palette, s.i) })} stroke={colorOf(o.palette, s.i)} />
              <text x={14} dy="0.32em" fontSize={LEG_PT * PT}>
                {s.title}
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

// ---------------------------------------------------------------- Survival graphs

function survivalGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const curves = table.datasets
    .map((d, i) => {
      const subjects: { time: number; event: boolean }[] = [];
      d.values.forEach((row, r) => {
        const v = row[0];
        const x = table.x[r];
        if (v === null || v === undefined || x === null || x === undefined) return;
        if (v === 0 || v === 1) subjects.push({ time: x, event: v === 1 });
      });
      return { i, title: d.title, subjects, km: subjects.length ? kaplanMeier(subjects) : null };
    })
    .filter((c) => c.km);
  if (!curves.length) return <EmptyNote W={W} H={H} text="Enter times in X and 1 (event) or 0 (censored)" />;
  const tmax = Math.max(...curves.flatMap((c) => c.km!.steps.map((s) => s.time)));
  const showLegend = curves.length > 1 && graph.options.legend !== false;
  const side = sideLegend(curves.map((c) => c.title), 26);
  const legendW = showLegend && !LEGEND_TOP ? side.width : 0;
  const titleH0 = o.title ? titleBand() : 6;
  const topLegend = showLegend && LEGEND_TOP ? legendRows(curves.map((c) => c.title), W - 16, 14) : null;
  const titleH = titleH0 + (topLegend?.height ?? 0);
  // Number at risk: a header line and one line per curve under the X axis.
  const riskLine = TICK_PT * PT * 1.35;
  const riskH = o.atRisk ? (curves.length + 1) * riskLine + 8 : 0;
  const axisBlock = TICK_PT * PT + 10 + (o.xTitle ? LABEL_PT * PT + 8 : 0);
  const bottom = H - axisBlock - riskH - 2;
  const y0 = scaleLinear().domain([0, 100]);
  const riskName = (t: string) => (t.length > 16 ? `${t.slice(0, 15)}…` : t);
  // Counts are centered on the ticks, so the names stop half a count's width plus a gap short of the axis.
  const riskGap = textWidth(String(Math.max(...curves.map((c) => c.subjects.length))), TICK_PT) / 2 + 8;
  const riskLabelW = o.atRisk ? Math.max(...curves.map((c) => textWidth(riskName(c.title), TICK_PT))) + riskGap + 6 : 0;
  const left = Math.max(yAxisWidth(y0, o.yTitle) + 2, riskLabelW);
  const right = W - 6 - legendW;
  const y = y0.range([bottom, titleH]);
  const nt = Math.max(2, Math.min(6, Math.floor((right - left) / 38)));
  const x = scaleLinear().domain([0, tmax || 1]).nice(nt).range([left, right]);
  const xticks = x.ticks(nt);
  const xstep = xticks.length > 1 ? xticks[1] - xticks[0] : 1;
  return (
    <g>
      {o.title && (
        <text x={(left + right) / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={o.yTitle} right={right} />
      {o.zeroLine && <ZeroLine y={y} left={left} right={right} />}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
      <line x1={left} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
      {xticks.map((t) => (
        <g key={t} transform={`translate(${x(t)},${bottom})`}>
          <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
          <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={TICK_PT * PT}>
            {fmtTick(t, xstep)}
          </text>
        </g>
      ))}
      </g>
      {o.xTitle && (
        <text x={(left + right) / 2} y={bottom + TICK_PT * PT + 16 + LABEL_PT * PT} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
      {o.atRisk && (
        <g data-el="at-risk" fontSize={TICK_PT * PT} tabIndex={-1} transform={mv('atRisk')}>
          <text x={4} y={bottom + axisBlock + 6 + riskLine * 0.7} fontWeight={700}>
            Number at risk
          </text>
          {curves.map((c, k) => {
            const ry = bottom + axisBlock + 6 + riskLine * (k + 1.7);
            const name = riskName(c.title);
            return (
              <g key={c.i}>
                <text x={left - riskGap} y={ry} textAnchor="end" fill={colorOf(o.palette, c.i)}>
                  {name}
                </text>
                {xticks.map((t) => (
                  <text key={t} x={x(t)} y={ry} textAnchor="middle">
                    {c.subjects.filter((sj) => sj.time >= t).length}
                  </text>
                ))}
              </g>
            );
          })}
        </g>
      )}
      {curves.map((c, ci) => {
        const color = colorOf(o.palette, c.i);
        let d = `M${x(0)},${y(100)}`;
        let S = 100;
        const ticks: { t: number; s: number }[] = [];
        for (const st of c.km!.steps) {
          d += `H${x(st.time).toFixed(2)}`;
          if (st.events > 0) {
            S = 100 * st.survival;
            d += `V${y(S).toFixed(2)}`;
          }
          if (st.censored > 0) ticks.push({ t: st.time, s: S });
        }
        return (
          <g key={c.i} data-el="series" data-i={c.i} tabIndex={-1}>
            <path d={d} fill="none" stroke="transparent" strokeWidth={8} data-screen-only />
            <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray={ci % 2 ? '4 2' : undefined}>
              <title>{`${c.title}: median survival ${Number.isFinite(c.km!.median) ? c.km!.median : 'undefined'}`}</title>
            </path>
            {/* Censored subjects: short vertical ticks, plus the data set's marker shape for a non-color cue. */}
            {ticks.map((tk, j) => (
              <line key={j} x1={x(tk.t)} x2={x(tk.t)} y1={y(tk.s) - 3.5} y2={y(tk.s) + 3.5} stroke={color} strokeWidth={1.2} />
            ))}
          </g>
        );
      })}
      {showLegend && (
        <g transform={withMove('legend', topLegend ? `translate(8,${titleH0 + 2 + (TICK_PT * PT) / 2})` : `translate(${right + 12},${titleH + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          <LegendFrame w={topLegend ? topLegend.width + 6 : side.width - 2} h={topLegend ? topLegend.rowsH : side.height} />
          {curves.map((c, k) => (
            <g key={c.i} transform={legendAt(`i${c.i}`, topLegend ? `translate(${topLegend.pos[k].x},${topLegend.pos[k].y})` : side.at(k))} data-el="legend-item" data-i={c.i}>
              <line x1={0} x2={14} stroke={colorOf(o.palette, c.i)} strokeWidth={1.5} strokeDasharray={k % 2 ? '4 2' : undefined} />
              <text x={19} dy="0.32em" fontSize={LEG_PT * PT}>
                {c.title}
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

// ---------------------------------------------------------------- Parts of whole

function partsGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const ds = table.datasets[0];
  const parts = (ds?.values ?? [])
    .map((row, r) => ({ r, v: row[0], label: table.rowTitles?.[r] || `Row ${r + 1}` }))
    .filter((p): p is { r: number; v: number; label: string } => p.v !== null && p.v !== undefined && Number.isFinite(p.v) && p.v > 0);
  if (!parts.length) return <EmptyNote W={W} H={H} text="Enter positive values for the parts" />;
  const total = parts.reduce((s, p) => s + p.v, 0);
  const titleH = o.title ? LABEL_PT * PT * 1.25 + 8 : 6;
  const legendW = Math.max(...parts.map((p) => textWidth(`${p.label}  ${((100 * p.v) / total).toFixed(1)}%`, TICK_PT))) + 22;
  const R = Math.min((W - legendW - 16) / 2, (H - titleH - 8) / 2);
  const cx = 8 + R;
  const cy = titleH + 4 + R;
  const inner = o.style === 'donut' ? R * 0.55 : 0;
  let a0 = -Math.PI / 2;
  const arcs = parts.map((p, k) => {
    const a1 = a0 + (2 * Math.PI * p.v) / total;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (rad: number, a: number) => `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
    const d =
      parts.length === 1
        ? `M${cx - R},${cy}a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0` + (inner ? `M${cx - inner},${cy}a${inner},${inner} 0 1,1 ${2 * inner},0a${inner},${inner} 0 1,1 ${-2 * inner},0` : '')
        : inner
          ? `M${pt(R, a0)}A${R},${R} 0 ${large} 1 ${pt(R, a1)}L${pt(inner, a1)}A${inner},${inner} 0 ${large} 0 ${pt(inner, a0)}Z`
          : `M${cx},${cy}L${pt(R, a0)}A${R},${R} 0 ${large} 1 ${pt(R, a1)}Z`;
    a0 = a1;
    // More parts than palette colors fall back to grey rather than repeating a hue.
    const fill = k < 6 ? colorFor(o.palette, k) : '#9a9a9a';
    return (
      <path key={p.r} d={d} fill={fill} stroke="#fff" strokeWidth={1.5} fillRule="evenodd" data-el="slice" data-row={p.r} tabIndex={-1}>
        <title>{`${p.label}: ${p.v} (${((100 * p.v) / total).toFixed(1)}%)`}</title>
      </path>
    );
  });
  return (
    <g>
      {o.title && (
        <text x={W / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      {arcs}
      <g transform={withMove('legend', `translate(${cx + R + 14},${cy - (parts.length * (TICK_PT * PT + 6)) / 2 + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        {parts.map((p, k) => (
          <g key={p.r} transform={legendAt(`r${p.r}`, `translate(0,${k * (TICK_PT * PT + 6)})`)} data-el="legend-item" data-row={p.r}>
            <rect x={0} y={-4} width={9} height={8} fill={k < 6 ? colorFor(o.palette, k) : '#9a9a9a'} />
            <text x={14} dy="0.32em" fontSize={TICK_PT * PT} data-tick="row" data-row={p.r}>
              {p.label}
              <tspan fill="#555">{`  ${((100 * p.v) / total).toFixed(1)}%`}</tspan>
            </text>
          </g>
        ))}
      </g>
    </g>
  );
}

/** The key a comparison bracket is hidden under. */
export function pairKey(a: number, b: number) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** A row's value in a Column table (the first number in the row), or null. */
function firstValue(row: (number | null)[] | undefined): number | null {
  const v = row?.find((c) => c !== null && c !== undefined && Number.isFinite(c));
  return v === undefined ? null : v;
}

/**
 * A violin: the kernel density of the values mirrored about the column's center, cut at
 * the smallest and largest value, with the median (solid) and quartiles (dashed) drawn across.
 */
function violinShape(
  vals: number[],
  d: Descriptives,
  cx: number,
  halfW: number,
  y: (v: number) => number,
  color: string,
  title: string,
) {
  const lo = d.min;
  const hi = d.max;
  const n = 64;
  const ys = Array.from({ length: n + 1 }, (_, k) => lo + ((hi - lo) * k) / n);
  const dens = vals.length >= 3 && hi > lo ? kde(vals, ys) : [];
  const peak = Math.max(0, ...dens.filter(Number.isFinite));
  const tip = <title>{`${title}: median ${+d.median.toPrecision(6)}, quartiles ${+d.q1.toPrecision(6)} to ${+d.q3.toPrecision(6)}, n=${d.n}`}</title>;
  if (!(peak > 0)) {
    return (
      <line x1={cx - halfW * 0.6} x2={cx + halfW * 0.6} y1={y(d.median)} y2={y(d.median)} stroke={color} strokeWidth={2}>
        {tip}
      </line>
    );
  }
  const w = (v: number) => (halfW * kde(vals, [v])[0]) / peak;
  const rightSide = ys.map((v, k) => `${(cx + (halfW * dens[k]) / peak).toFixed(2)},${y(v).toFixed(2)}`);
  const leftSide = ys.map((v, k) => `${(cx - (halfW * dens[k]) / peak).toFixed(2)},${y(v).toFixed(2)}`).reverse();
  const across = (v: number, dash?: string, sw = 1.1) => (
    <line x1={cx - w(v)} x2={cx + w(v)} y1={y(v)} y2={y(v)} stroke={color} strokeWidth={sw} strokeDasharray={dash} />
  );
  return (
    <g>
      <path d={`M${rightSide.join('L')}L${leftSide.join('L')}Z`} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.3} strokeLinejoin="round">
        {tip}
      </path>
      {across(d.q1, '2.5 2')}
      {across(d.q3, '2.5 2')}
      {across(d.median, undefined, 2)}
    </g>
  );
}

/** Split a label at the space closest to its middle. */
function splitLabel(l: string): string[] {
  const spaces = [...l.matchAll(/ /g)].map((m) => m.index!);
  if (!spaces.length) return [l];
  const mid = l.length / 2;
  const at = spaces.reduce((b, i) => (Math.abs(i - mid) < Math.abs(b - mid) ? i : b), spaces[0]);
  return [l.slice(0, at), l.slice(at + 1)];
}

function EmptyNote({ W, H, text }: { W: number; H: number; text: string }) {
  return (
    <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={9 * PT} fill="#888">
      {text}
    </text>
  );
}

/** Shared with graph renderers in their own files (histogram.tsx). */
export { look, markR, fillOf, TITLE_PT, errorHalf, errorLow, markFill, shapeOf, wholeYTicks, AXIS, EmptyNote, LABEL_PT, LEGEND_TOP, PT, TICK, TICK_PT, YAxis, colorOf, fmtTick, legendRows, niceY, stepTicks, textWidth, yAxisWidth };
